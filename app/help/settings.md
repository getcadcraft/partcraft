---
title: PartCraft settings
summary: Choose how the view turns and how fast, which mouse buttons turn it, make a trackpad swipe turn and pan the part, turn automatic relations while sketching on or off, and set how many threads the simulation solvers use.
section: reference
order: 15
keywords: my workshop, my machines, my tools, materials on hand, machines I own, design for my machines, project policy, design policy, project defaults, team defaults, enforced, required settings, project template, graphics card, GPU, video card, discrete, integrated, battery, profiles, settings profile, save settings, export settings, import settings, switch settings, moving the view, turning style, upright, free turning, roll, arcball, turning speed, pan speed, zoom speed, sensitivity, mouse buttons, mouse preset, navigation preset, middle click center, two fingers, snap angle, step, settings, preferences, options, mouse, middle button, wheel button, orbit, rotate, turn, trackpad, touchpad, scroll, swipe, pinch, relations, constraints, auto constrain, automatic relations, snap, coincident, threads, solver threads, cores, processors, multi-threaded, faster solve, parallel, search settings, find a setting, default for new designs, new design defaults, hover edge width, highlight width, hidden edges, show hidden edges under the pointer, faces that lie on each other, flicker, flickering faces, shimmer, overlap, hatch, see the back of the part, edge under the pointer, thicker edge, use as default, grid from below, ground from underneath, fade base plane, underside, reset to standard defaults, start units, start material, sound, tone, chime, beep, notification, job finished, lighting, lights, light sources, fill light, back light, main light, surrounding light, brighten shadow side, 3D look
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
- **Free**: the view turns like a ball under your hand. Drag across the middle of the view to turn about the line square to your drag; drag round the rim of the view (its outer part) to roll the picture. No direction is kept up. Turn over the top and the model keeps turning (Upright stops at the pole). The view cube, Alt+1 to Alt+4, Home and going to a saved view work in both styles, and a view saved while rolled comes back rolled. Choosing Upright levels the view.

The [view cube](topic:view-cube) and the standard views stand the part upright again, and choosing {{ui:Upright}} levels the view at once. To look at the underside of a part and turn it level on the screen, choose {{ui:Free}}, turn to the underside, then drag round the rim.

With {{ui:Free}}, hold {{key:Shift+Alt}} while you drag to keep the view level for as long as the keys are down (see [Roll and level](topic:view-cube#roll-and-level)). To keep a side view from being turned at all, see [Hold a side view](topic:view-cube#hold).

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
| {{ui:Touchpad}} | as {{ui:PartCraft}}, and a two-finger scroll | as {{ui:PartCraft}}, and {{key:Shift}} with a two-finger scroll | pinch zooms; with {{ui:Free}} turning, {{key:Alt}} with a scroll rolls the view |
| {{ui:My own}} | you choose what each of the three buttons does: turn, pan, zoom or nothing | | |

The line under the list says what the set in use does. The wheel zooms in every set.

**Middle click centers**: click the wheel button on a corner, an edge or a face of the part without dragging. That point moves to the middle of the view, and turning is then about it. A click on empty space does nothing.

A right click without a drag still does what it did: it opens the [marking menu](topic:marking-menu) when that is on, and a component's menu in an assembly. With the right button turning, a slow right drag turns instead of panning.

### Two fingers and the step

- {{ui:Two fingers}}: {{ui:Pan}} (the start) or {{ui:Turn}}, for touch screens. A pinch zooms either way. With {{ui:Turn}}, three fingers pan.
- {{ui:Step while turning}}: 15° at the start; 5, 10, 30, 45, 90° or {{ui:Off}}. Start a turning drag, then press {{key:Shift}}: the view moves in steps until you let the key go. {{key:Shift}} held **before** the drag keeps its usual meaning (it swaps turning and panning). On a touch screen, press {{ui:Step}} on the touch keys. In upright turning the steps are of the compass direction and the height you look from; in free turning they are steps of the turn made since the drag began.
- {{ui:Roll step}}: 15° at the start; 5, 10, 30, 45 or 90°. How far {{key:Alt+left}} and {{key:Alt+right}} roll the view each time. See [Roll and level](topic:view-cube#roll-and-level).

## Pen

The {{ui:Pen}} group (lab build) is for drawing with a pen: {{ui:The pen never turns the view}}, {{ui:Hold the pen still to open the right-click menu}} with the time it takes, and {{ui:A quick back and forth switches Line to an arc}}. It also shows what the pen's side button, second barrel button and eraser end do, with {{ui:Choose what the pen buttons do}}. See [With a pen](topic:trackpad-and-touch#with-a-pen).

## 3D look {#3d-look}

{{ui:Settings}}, {{ui:PartCraft}}, {{ui:3D look}} (lab build) chooses how the 3D view is lit. The change shows at once.

- {{ui:Classic}} (the start): a plain background and light from one side.
- {{ui:Soft}}: light from all around, darker where faces meet (inside corners, grooves, the foot of a wall), a background that fades from top to bottom in the colors of the theme, and lighter edge lines.

The colors of bodies, appearances and highlights are the same in both. The look applies to {{ui:Shaded with edges}}, {{ui:Shaded, no edges}} and {{ui:See-through}} (without the darkening between faces in that one); {{ui:Hidden line}} and {{ui:Wireframe}} only take the background. A screenshot and a picture saved from the view show the look on screen; pictures made by Render do not change.

Soft leaves out the darkening where faces meet when the processor draws the view or safe graphics is on, and the line under the setting says so. On a slow computer it is also left out while the view moves and comes back when the view rests.

This browser remembers the choice, and a settings profile (below) carries it.

### Light sources {#light-sources}

{{ui:Light sources}}, under the lighting choice (lab build), sets the four lights of the view one by one:

- {{ui:Main}}: the light the view has always had.
- {{ui:Fill}}: a weaker light that lifts the side the main light leaves dark. Off at the start.
- {{ui:Back}}: a light from behind the part that picks out its outline. Off at the start.
- {{ui:Surrounding}}: the light that comes from all around.

Each has a tick to switch it off and a {{ui:Strength}} from 0 to 3. {{ui:Main}}, {{ui:Fill}} and {{ui:Back}} also have a direction: {{ui:Direction around}} (0° from your side, positive to the right) and {{ui:Direction up}}. {{ui:Fixed to}} says what the light stays with when you turn the view: {{ui:My view}}, so it travels with you, or {{ui:The model}}, so a lit face stays lit.

At the start {{ui:Main}} shines from close to your own side; its direction sliders take over from your first change to its direction or to {{ui:Fixed to}}, so that first step moves the light more than the later ones.

{{ui:Balanced}} switches all four on: main 1.1, fill 0.5 from the other side and lower, back 0.4 from behind and above, surrounding 1.0. {{ui:Defaults}} puts the picture back exactly as it was.

{{ui:Classic}} and {{ui:Soft}} each keep their own changes, and a settings profile carries them. The changes show at once, are kept in this browser and are in screenshots and pictures saved from the view; pictures made by Render do not change. In the safe view, which has one light of its own, they do not apply.

## Edge under the pointer

{{ui:Hover edge width}} makes the edge highlighted under the pointer thicker, by 1 to 14 screen pixels, at every zoom. At {{ui:Standard}} (the start) it looks as it always did. Faces and what you have picked are drawn as before. This browser remembers the value.

{{ui:Show hidden edges under the pointer}} (off at the start) draws the edges that lie behind the part's faces as thin faint lines while the pointer is over the part, and takes them away when it leaves. Picking, the hover highlight and snapping work as before. With several bodies only the edges of the body under the pointer are drawn; when bodies cannot be told apart (an imported mesh), the whole part's. Hidden bodies show no edges. There are no lines in a sketch, while a mouse button is down (turning or moving the view), in a machining simulation, in an assembly or on touch without a mouse. This browser remembers the choice.

{{ui:Bead surfaces on welds}} (on at the start) draws the beads of a Weld step that has a {{ui:Process}} with that process's surface: ripples, bands, cups or puddles. Off, every bead is plain. It changes the picture only, never the part. This browser remembers the choice.

{{ui:Show sizes on click}} (off at the start): a click on a face or an edge shows the sizes of the feature that made it, with its arrows and the dimensions of its sketch on the sketch plane, to change in place. It selects nothing, so Properties still shows the face. See [Change the sizes of a part](topic:change-sizes#show-sizes-on-click). Kept in this browser.

## Faces that lie on each other

When flat faces of two bodies lie over each other in one plane, both want the same pixels, and the two colors can flicker as you turn the view. {{ui:Faces that lie on each other}} has three choices:

- {{ui:Hatch}} (the start): the shared area shows one color, that of the body later in the list of bodies. Pick one of those bodies (a face of it, or {{key:Mod}}+click on its row in the list) and the shared area, and only it, is hatched in the warning color, with a line in the status bar that counts the shared areas. A body as tall as the one it overlaps shares both its top and its bottom, so the line says 2. Clear the selection and the hatch goes.
- {{ui:Calm}}: the one steady color, with no marks.
- {{ui:As before}}: the drawing as it was, which may flicker.

Faces that look away from each other (a block standing on a plate) are not hatched or counted: neither is seen. Curved faces, faces within one body, and faces more than a thousandth of a millimeter apart are not counted either. A very large part is checked up to 100 bodies and 1500 flat faces each, and the status bar says when faces were left out. The steady color is kept for the first eight bodies of the list; from the eighth on, bodies share one depth. The part view draws it; assemblies, {{ui:Illustrate}}, renders and exported files are unchanged. This browser remembers the choice, and settings profiles keep it.

## Wheel step while dragging

In the lab. While a drag arrow of a feature is held, one notch of the mouse wheel changes the value by a step instead of zooming. **Length (mm)**: empty (**Automatic**, the start) takes the round step the drag already moves in; or type your own, from 0.001 to 1000. **Angle (°)**: 1 at the start, from 0.01 to 90. {{key:Shift}} is ten times the step and {{key:Ctrl}} a tenth. A count always changes by one. The same two steps are used while you drag sketch items, assembly parts, markers, a reference picture and a body in **Move body**, and while you draw a line or a measurement ([The wheel while you drag other things](topic:change-sizes#the-wheel-while-you-drag-other-things)). See [Change the sizes of a part](topic:change-sizes#the-mouse-wheel-while-you-hold-an-arrow). Kept in this browser.

### Touchpad set, and switching to it by itself

In the lab build. With the {{ui:Touchpad}} set chosen, every two-finger scroll turns the view (in a sketch or on a drawing sheet it pans), also when **Scrolling** is set to "Mouse wheel". A mouse wheel then turns the view too, so use this set only on a touchpad.

**Switch to the Touchpad set while I use a touchpad** (off at the start), under the list of sets, does it for you. Your chosen set stays as it is and is what a [settings profile](topic:settings#profiles) carries; only the set in use changes:

- Three touchpad-like scroll steps within two seconds: the {{ui:Touchpad}} set is used.
- One step of a mouse wheel, or a press of the middle button: your own set is used again.
- Nothing changes while a button is down or you drag; it changes when you let go.
- The status line names the set in use each time it changes.

A very fast first swipe can look like a mouse wheel step; the next few steps of the swipe bring the {{ui:Touchpad}} set back. The tick is greyed while **Scrolling** is set to "Mouse wheel", because then no touchpad is looked for. With **Scrolling** set to "Trackpad", a mouse wheel step brings your own buttons back, but scrolling still turns the view.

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

## Sketching: when a sketch opens

**When a sketch opens** (in the lab): **Turn the view square to it** (at the start) turns the camera to look straight at the sketch plane. **Keep the view** leaves the camera where it is and you sketch in the turned view. {{ui:Square to the sketch}} on the sketch bar switches between the two at any time. A change takes effect the next time a sketch is opened. See [Keep the view](topic:sketch-basics#keep-the-view).

## Time worked on a part

**Keep the time worked on a part** (in the lab, off at the start): counts the time you work on a part or assembly and saves the total in its file, so whoever gets the file can see it. See [Time worked](topic:part-properties#time-worked).

## Screen size for Actual size

How many pixels of this screen make an inch, as used by {{ui:Actual size}}. {{ui:Set again}} opens the card (a bank card or a ruler), {{ui:Forget}} returns to not set. The value stays in this browser. See [Actual size](topic:view-cube#actual-size).

## Typing a decimal comma

**Read a decimal comma** (on at the start) is for when the app is in a language that writes decimals with a comma, such as German, French or Spanish (Spain). A box that takes a size, an angle or a factor then reads a single number typed as `2,5` as 2.5; a point still works.

- A box for several values (a point, a list, a table row) takes a semicolon between them, as in `10,5; 20`. In the surfaces panel's points box a semicolon separates whole points, so put spaces between the numbers of one point.
- In a sum or a formula, write decimals with a point: a comma there still separates the arguments of a function.
- Type numbers without a thousands mark: `1.000,5` and `1 000` are not read, and `1.000` is 1.
- Files and scripts are not affected. What an assistant types is normally read as written; a box that is read only after your next key or click reads it by this rule. The numbers the app shows do not change.

Off: the boxes read what you type as they do in English.

## Corner indicator

What shows in the corner of the 3D view: **View cube** (the start; top right — click a face, edge or corner to look from there, drag it to orbit, drag its compass ring to turn the model), **Axis icon** (a small X, Y, Z marker at the bottom left that turns with the view: X red, Y green, Z blue) or **None**. Neither shows while you sketch or on the drawing sheet. See [The view cube](topic:view-cube).

## Grid and ground from below

{{ui:Grid and ground from below}} is a slider from 0 to 100 % (100 % at the start, which changes nothing). It is in the lab build of PartCraft. When you look up at the part from underneath, the fill of the **Top** base plane is multiplied by it: at 50 % it is half as strong, and at 0 % it is not drawn, so only the plane's outline and the grid lines are between you and the part. The Front and Right planes do not change, and nothing changes while you look from above. A selected plane, or one under the pointer, keeps its highlight, and you can still pick the Top plane in the view and in the history. Through the edge-on angle the change is eased over a few degrees. This browser remembers the setting; it is not saved in the part.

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

## Graphics card

Some computers have two graphics cards (also called video cards or GPUs), for example a laptop with a built-in (integrated) card and a separate (discrete) one. Under {{ui:Settings}}, {{ui:PartCraft}}, {{ui:Graphics card}}, you can ask the browser which one PartCraft should draw with:

- {{ui:Let the browser decide}} (the start): no request is made.
- {{ui:Ask for the faster card}}: for large parts and simulations. It usually uses more battery.
- {{ui:Ask for the power-saving card}}: for longer battery life.

The choice takes effect when the page is loaded again. It applies to the 3D view and to the simulation window of Manufacture. The line {{ui:In use}} names the card the view is drawing with now, as the browser reports it; some browsers give a general name or none, and then the section says so. A name does not tell you whether that card is the faster one of the two.

It is a request: the browser may decline it. If the name does not change, look in your operating system's display or graphics settings for the setting that chooses a card for each program, and set it for your browser there. If the 3D view cannot start with the request, it starts without it and the section says so.

The choice is for this computer: {{ui:Account sync}} does not send it to your other devices. A profile (below) does carry it. It has not been tested on a computer with two graphics cards.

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

A profile holds the settings on this page: turning the view, speeds and mouse buttons, scrolling, the corner indicator, sketching helpers, the marking menu, drawing and print-check settings, solver threads, the graphics card, the printer bed and the saved default for new designs (below). It does not hold the part, the General settings, keyboard keys, or anything about an account. Profiles are kept in this browser and in the files you save; they are never sent to our servers. {{ui:Reset PartCraft settings}} does not delete them.

### For whoever hosts a copy: `host.json`

A profile also carries the menu style and the layout. If you host your own copy of PartCraft (the browser edition), put an exported profile file beside its `index.html` and name it in a file called `host.json` there:

`{ "partcraft": { "profile": "school.partcraft-settings.json", "fixed": ["scroll", "menuStyle", "layout"] } }`

People start with the profile's values where they have stored none of their own in that copy (add `"profileWins": true` to apply it at every start). PartCraft stores its settings together once one is changed, so someone who has used the copy before keeps their own values unless the profile wins. The options listed in `fixed` cannot be changed there by {{ui:Settings}}, a key, a command or an imported profile; they are shown disabled with the line {{ui:Set by the host of this copy}}. What a person had stored is untouched and comes back when the file is removed.

This is a setting of the copy, **not a lock**. The desktop Studio does not read it. `INSTALL.md` in the edition says more.

### Tools the host has hidden

A `host.json` can also take single tools off the screen: `{ "partcraft": { "hide": ["view.section", "view.measure"] } }`. Their buttons leave the toolbar, ribbon, toolbox and menus in every menu style and layout, and {{ui:Settings}} says {{ui:The host of this copy has hidden n tools}}; click the line for the list. A hidden tool's key and typed name still run it, unless `fixed` also holds `hide:` and the id (`"hide:view.section"`): then they are refused with {{ui:Set by the host of this copy}}. A key that does its job without the tool's button (for example one that deletes or hides what is selected) still works.

The file can hold **setups**, one for each page or class: `"setups": { "short": { "hide": ["view.section"] } }`. Open the app with `?host=short` in its address to use it. A setup may give `class`, `profile`, `profileWins`, `fixed` and `hide`, and each replaces the file's own value. An address without `?host=`, or with a name the file does not list, uses the file's own values. `INSTALL.md` says how your own server can give each person a different file.

## Defaults for new designs

In the lab build. To start every new design the way one you have set up is, open that design, clear the selection so {{ui:Properties}} shows the part, and choose {{ui:Use as default for new designs}} under {{ui:New designs}}. What is kept:

- the unit sizes are shown and typed in, with its decimal places or fraction step (for example inches in eighths, a step of 0.125), and the unit Measure answers in;
- the material, one of your own material cards included;
- the part's {{ui:Print clearance}} (set it in {{ui:Check for 3D printing}});
- the sketch grid, on or off, and a grid [spacing of your own](topic:part-units#a-spacing-of-your-own) if the design has one (with its number of lines per darker line). If the spacing is {{ui:Automatic}}, none is saved and new designs follow the zoom;
- the Sketching ticks in {{ui:Settings}}, then {{ui:PartCraft}}: relations while drawing, Fully define, sketch state marks and dimension as you draw.

The design's **welding symbol standard** (ISO or AWS, [chosen in the drawing settings](topic:drawing-notes#the-welding-symbol-standard-of-a-design)) is kept with these defaults and in a project folder's policy: a new design starts with it, and a required policy names a design that differs.

{{ui:New}} and {{ui:Close}} then start from these, and set the grid and the Sketching ticks to match, even if you changed them since. The saved unit wins over the unit picked last. The design you have open, and any file you open, keep their own settings; an older file in millimeters stays in millimeters. The line under the buttons says what is saved.

{{ui:Apply to this design}} puts the saved default onto the design that is open: units, material, {{ui:Print clearance}} (threads and holes that follow it change too), the sketch grid with its spacing, and the Sketching ticks. A default saved with no material leaves the part's material as it is, one with no clearance leaves its clearance, and one with no grid spacing leaves its spacing. One {{ui:Undo}} returns the part's own units, material, clearance and grid spacing; the grid switch and the ticks are settings, so Undo leaves them as applied. The button is off when nothing is saved.

{{ui:Reset to standard defaults}} forgets it: new designs start in millimeters, with no material and no {{ui:Print clearance}}, with the sketch grid off and its spacing {{ui:Automatic}}. The Sketching ticks stay as they are. {{ui:Reset PartCraft settings}} forgets it too.

The default is kept in this browser with the other settings, and a profile (above) carries it: export the profile to keep a copy or to move it to another computer, then import it there and choose {{ui:Apply}}. If you are signed in and use {{ui:Account sync}} (in {{ui:Settings}}, then {{ui:Global}}), the saved default also goes to your account with PartCraft's other settings, so your other devices start new designs the same way.

## My workshop

In the lab build. List the machines and materials **you** have, and an assistant designs for them. Clear the selection so {{ui:Properties}} shows the part; {{ui:My workshop}} is under {{ui:New designs}}. It is empty until you tick something, and nothing changes while it is empty.

- **Machines.** Tick what you have: a saw, 3D printer, laser cutter, craft cutter, CNC router, mill, lathe, or a cutting or printing service. Each ticked one opens a row for a name, its working size and a note. Unticking hides the row and keeps what you typed.
- **A size from a set-up machine.** For a 3D printer, choose it under {{ui:Size from}} from your [printers](topic:print-3d#printers-and-print-materials); for a router, mill or lathe, from your [machines](topic:manufacture). The size is then read from there. If that record is renamed or deleted, the row says it was not found and uses the size typed in the row. A laser, saw, craft cutter or service has its size typed.
- **Materials on hand.** {{ui:Add material}} gives a row: name, form, thickness, how many pieces, the width and length of a piece, and a note. A blank size is not checked.
- **A rule of your own**, one line, such as which material to prefer.
- {{ui:Export workshop}} saves `partcraft-workshop.json`; {{ui:Import (replaces)}} reads one and replaces your list. Settings profiles do not carry the workshop.

The list is kept in this browser, not in a part or a project folder. When something is ticked, a question in the Ask box tells the assistant to read the list before it designs. The assistant gets two tools: one reads the list, the other measures whether a part fits a machine and says why not (see [AI assistants](topic:use-with-ai-assistants#design-for-your-own-machines)). An instruction cannot make an assistant obey; the fit check is the check, so ask for it.

The fit check takes a printer, mill, lathe or service any way up, turning the part in 1° steps about one of its axes at a time. A laser, saw, craft cutter or router takes it lying flat, with a listed sheet or board within 0.2 mm of its thickness. A part tilted about two axes at once can fit when the check says it does not. It measures the outer box only: not the reach of a cutter, overhangs, or the swing of a lathe.

## A policy for a project folder

In the lab build. A project folder you chose in {{ui:Documents}} can carry a policy: the units, material, {{ui:Print clearance}} and grid spacing every design in that folder should start with. It is one small file, `partcraft-policy.json`, at the top of the folder, so it travels with the folder (a team that tracks files in {{ui:Documents}} sees it in the list and gets its history). Your own {{ui:Use as default for new designs}} stays as it is, on your computer.

Choose the project folder, set up a design the way the project wants it, clear the selection, and under {{ui:New designs}} in {{ui:Properties}} choose {{ui:Save as the policy of this project}}. It asks for the mode (and, if the folder already has a policy, whether to replace it):

- **Suggested:** {{ui:New}} and {{ui:Close}} start from the project's policy instead of your own default, while that folder is chosen. Nothing else is asked.
- **Required:** the same, and a design opened from the folder that differs shows a line under the app bar naming what differs (the first two, then how many more) with {{ui:Apply policy}} and {{ui:Not now}}. Checking in a design that still differs asks {{ui:Apply policy and check in}}, {{ui:Check in anyway}} or {{ui:Cancel}}. Saving is never blocked, and a policy is never applied by itself.

{{ui:Apply policy to this design}} works like {{ui:Apply to this design}}: one Undo returns units, material, clearance and grid spacing. {{ui:Remove the policy}} asks first and deletes the file. Choose no folder and {{ui:New}} follows your own default again.

What stays personal: the Sketching ticks and the sketch grid switch are settings of your computer. Applying a policy sets them as {{ui:Apply to this design}} does, but a required policy never reports them as a difference. A file that cannot be read (damaged, or made by a newer version) is named in the block; nothing else changes, and nothing is overwritten without the replace question. A policy needs a folder on the computer; a cloud folder cannot hold one yet. If the folder is read-only, the block says the file could not be changed.

