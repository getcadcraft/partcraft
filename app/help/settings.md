---
title: PartCraft settings
summary: Choose how the view turns and how fast, which mouse buttons turn it, make a trackpad swipe turn and pan the part, turn automatic relations while sketching on or off, and set how many threads the simulation solvers use.
section: reference
order: 15
keywords: project policy, design policy, project defaults, team defaults, enforced, required settings, project template, graphics card, GPU, video card, discrete, integrated, battery, profiles, settings profile, save settings, export settings, import settings, switch settings, moving the view, turning style, upright, free turning, roll, arcball, turning speed, pan speed, zoom speed, sensitivity, mouse buttons, mouse preset, navigation preset, middle click center, two fingers, snap angle, step, settings, preferences, options, mouse, middle button, wheel button, orbit, rotate, turn, trackpad, touchpad, scroll, swipe, pinch, relations, constraints, auto constrain, automatic relations, snap, coincident, threads, solver threads, cores, processors, multi-threaded, faster solve, parallel, search settings, find a setting, default for new designs, new design defaults, hover edge width, highlight width, hidden edges, show hidden edges under the pointer, see the back of the part, edge under the pointer, thicker edge, use as default, reset to standard defaults, start units, start material, sound, tone, chime, beep, notification, job finished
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
- {{ui:Roll step}}: 15° at the start; 5, 10, 30, 45 or 90°. How far {{key:Alt+left}} and {{key:Alt+right}} roll the view each time. See [Roll and level](topic:view-cube#roll-and-level).

## Edge under the pointer

{{ui:Hover edge width}} makes the edge highlighted under the pointer thicker, by 1 to 14 screen pixels, at every zoom. At {{ui:Standard}} (the start) it looks as it always did. Faces and what you have picked are drawn as before. This browser remembers the value.

{{ui:Show hidden edges under the pointer}} (off at the start) draws the edges that lie behind the part's faces as thin faint lines while the pointer is over the part, and takes them away when it leaves. Picking, the hover highlight and snapping work as before. With several bodies only the edges of the body under the pointer are drawn; when bodies cannot be told apart (an imported mesh), the whole part's. Hidden bodies show no edges. There are no lines in a sketch, while a mouse button is down (turning or moving the view), in a machining simulation, in an assembly or on touch without a mouse. This browser remembers the choice.

{{ui:Show sizes on click}} (off at the start): a click on a face or an edge shows the sizes of the feature that made it, with its arrows and the dimensions of its sketch on the sketch plane, to change in place. It selects nothing, so Properties still shows the face. See [Change the sizes of a part](topic:change-sizes#show-sizes-on-click). Kept in this browser.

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

## Typing a decimal comma

**Read a decimal comma** (on at the start) is for when the app is in a language that writes decimals with a comma, such as German, French or Spanish (Spain). A box that takes a size, an angle or a factor then reads a single number typed as `2,5` as 2.5; a point still works.

- A box for several values (a point, a list, a table row) takes a semicolon between them, as in `10,5; 20`. In the surfaces panel's points box a semicolon separates whole points, so put spaces between the numbers of one point.
- In a sum or a formula, write decimals with a point: a comma there still separates the arguments of a function.
- Type numbers without a thousands mark: `1.000,5` and `1 000` are not read, and `1.000` is 1.
- Files and scripts are not affected. What an assistant types is normally read as written; a box that is read only after your next key or click reads it by this rule. The numbers the app shows do not change.

Off: the boxes read what you type as they do in English.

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

## Defaults for new designs

In the lab build. To start every new design the way one you have set up is, open that design, clear the selection so {{ui:Properties}} shows the part, and choose {{ui:Use as default for new designs}} under {{ui:New designs}}. What is kept:

- the unit sizes are shown and typed in, with its decimal places or fraction step (for example inches in eighths, a step of 0.125), and the unit Measure answers in;
- the material, one of your own material cards included;
- the part's {{ui:Print clearance}} (set it in {{ui:Check for 3D printing}});
- the sketch grid, on or off, and a grid [spacing of your own](topic:part-units#a-spacing-of-your-own) if the design has one (with its number of lines per darker line). If the spacing is {{ui:Automatic}}, none is saved and new designs follow the zoom;
- the Sketching ticks in {{ui:Settings}}, then {{ui:PartCraft}}: relations while drawing, Fully define, sketch state marks and dimension as you draw.

{{ui:New}} and {{ui:Close}} then start from these, and set the grid and the Sketching ticks to match, even if you changed them since. The saved unit wins over the unit picked last. The design you have open, and any file you open, keep their own settings; an older file in millimeters stays in millimeters. The line under the buttons says what is saved.

{{ui:Apply to this design}} puts the saved default onto the design that is open: units, material, {{ui:Print clearance}} (threads and holes that follow it change too), the sketch grid with its spacing, and the Sketching ticks. A default saved with no material leaves the part's material as it is, one with no clearance leaves its clearance, and one with no grid spacing leaves its spacing. One {{ui:Undo}} returns the part's own units, material, clearance and grid spacing; the grid switch and the ticks are settings, so Undo leaves them as applied. The button is off when nothing is saved.

{{ui:Reset to standard defaults}} forgets it: new designs start in millimeters, with no material and no {{ui:Print clearance}}, with the sketch grid off and its spacing {{ui:Automatic}}. The Sketching ticks stay as they are. {{ui:Reset PartCraft settings}} forgets it too.

The default is kept in this browser with the other settings, and a profile (above) carries it: export the profile to keep a copy or to move it to another computer, then import it there and choose {{ui:Apply}}. If you are signed in and use {{ui:Account sync}} (in {{ui:Settings}}, then {{ui:Global}}), the saved default also goes to your account with PartCraft's other settings, so your other devices start new designs the same way.

## A policy for a project folder

In the lab build. A project folder you chose in {{ui:Documents}} can carry a policy: the units, material, {{ui:Print clearance}} and grid spacing every design in that folder should start with. It is one small file, `partcraft-policy.json`, at the top of the folder, so it travels with the folder (a team that tracks files in {{ui:Documents}} sees it in the list and gets its history). Your own {{ui:Use as default for new designs}} stays as it is, on your computer.

Choose the project folder, set up a design the way the project wants it, clear the selection, and under {{ui:New designs}} in {{ui:Properties}} choose {{ui:Save as the policy of this project}}. It asks for the mode (and, if the folder already has a policy, whether to replace it):

- **Suggested:** {{ui:New}} and {{ui:Close}} start from the project's policy instead of your own default, while that folder is chosen. Nothing else is asked.
- **Required:** the same, and a design opened from the folder that differs shows a line under the app bar naming what differs (the first two, then how many more) with {{ui:Apply policy}} and {{ui:Not now}}. Checking in a design that still differs asks {{ui:Apply policy and check in}}, {{ui:Check in anyway}} or {{ui:Cancel}}. Saving is never blocked, and a policy is never applied by itself.

{{ui:Apply policy to this design}} works like {{ui:Apply to this design}}: one Undo returns units, material, clearance and grid spacing. {{ui:Remove the policy}} asks first and deletes the file. Choose no folder and {{ui:New}} follows your own default again.

What stays personal: the Sketching ticks and the sketch grid switch are settings of your computer. Applying a policy sets them as {{ui:Apply to this design}} does, but a required policy never reports them as a difference. A file that cannot be read (damaged, or made by a newer version) is named in the block; nothing else changes, and nothing is overwritten without the replace question. A policy needs a folder on the computer; a cloud folder cannot hold one yet. If the folder is read-only, the block says the file could not be changed.

