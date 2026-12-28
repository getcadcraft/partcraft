---
title: Trackpad, touch and small screens
summary: How to turn, pan and zoom with a Mac or laptop trackpad, what works on a touch screen and what still needs a keyboard, and how the screen rearranges on a phone or narrow window.
section: reference
order: 50
keywords: trackpad, touchpad, magic mouse, mac, pen, stylus, hold still, back and forth, touch, tablet, ipad, phone, pinch, two finger, right click, secondary click, gestures, small screen, mobile
---

PartCraft is made for a mouse with a wheel and a middle button, but a trackpad works well once you know the gestures, and a touch screen works for looking at parts and simple sketching.

## Trackpad

:::mac
| To | Do this |
|---|---|
| Turn the part (3D) | Click and drag with one finger (or drag with three fingers, if you turned on three-finger drag) |
| Pan (3D) | Hold {{key:Shift}} (or ⌘) and click-drag, or click-drag with two fingers pressed (a secondary-click drag) |
| Turn the part, swiping | Swipe with two fingers; with {{key:Shift}}, the swipe pans. Needs **Scrolling** set to "Work it out" (the start) or "Trackpad" |
| Zoom (3D and sketch) | Pinch. Zoom goes toward the pointer. With **Scrolling** set to "Mouse wheel", a two-finger scroll zooms too |
| Right-click | Click with two fingers, or {{key:Ctrl}}+click |
| Pan in a sketch | Swipe with two fingers ("Work it out" or "Trackpad"), or click-drag with two fingers pressed. {{key:Shift}}+drag does not pan in a sketch (it draws a selection window) |
| Add to a selection in a sketch | {{key:Shift}}+click or ⌘+click |

Turn on secondary click in **System Settings, Trackpad, Point & Click** if two-finger click does nothing.
:::

:::windows linux
| To | Do this |
|---|---|
| Turn the part (3D) | Press the touchpad (or tap and hold) and drag |
| Pan (3D) | Hold {{key:Shift}} or {{key:Ctrl}} and drag, or drag with the right button area pressed |
| Turn the part, swiping | Swipe with two fingers; with {{key:Shift}}, the swipe pans. Needs **Scrolling** set to "Work it out" (the start) or "Trackpad" |
| Zoom (3D and sketch) | Pinch where the touchpad supports it. Zoom goes toward the pointer. With **Scrolling** set to "Mouse wheel", a two-finger scroll zooms |
| Right-click | Two-finger tap, or the lower-right corner of the touchpad |
| Pan in a sketch | Swipe with two fingers ("Work it out" or "Trackpad"), or drag with the right button area pressed. {{key:Shift}}+drag does not pan in a sketch |
| Add to a selection in a sketch | {{key:Shift}}+click or {{key:Ctrl}}+click |
:::

**The Touchpad set** (lab build): choose it under **Moving the view**, **Mouse buttons**, and every two-finger scroll turns the view, {{key:Shift}} + scroll pans, a pinch zooms and, with free turning, {{key:Alt}} + scroll rolls the view. If you use both a mouse and a touchpad, tick **Switch to the Touchpad set while I use a touchpad**: PartCraft then changes over by itself and back. See [Touchpad set](topic:settings#touchpad-set-and-switching-to-it-by-itself).

A view that turns or pans too fast on your trackpad: lower **Turning speed** or **Pan speed** under **Moving the view** in [PartCraft settings](topic:settings).

**Scrolling** is in [PartCraft settings](topic:settings): "Work it out" (the start) treats sideways or fine-grained scrolling as a trackpad, "Trackpad" always does, "Mouse wheel" never does. A pinch zooms in all three.

The arrow keys turn the 3D view and {{key:Shift}} with the arrows pans, once you have clicked in the view: handy on a trackpad. {{key:Plus}} and {{key:Minus}} zoom.

## Touch screens

PartCraft reads touch input, so tablets, touch laptops and phones work, with limits.

:::touch
**Touch keys**

Once you touch the screen, a small bar appears at the lower right of the view with the keys a finger lacks. It goes away when you use a mouse.

- {{ui:Esc}}: the Esc key. It cancels what you started or steps back, exactly as the key does.
- {{ui:Add}} (in a sketch, with Select): while it is on, each tap adds an item to the selection or takes it out, like {{key:Shift}}+click. Tap it again to go back to one item at a time.
- {{ui:Step}} (in the 3D view): while it is pressed, turning moves in steps (15° at the start; set under {{ui:Settings}}, **Moving the view**).
- {{ui:Done}} (while you draw a line chain, a spline or a polygon): finishes it, like {{ui:Finish}}.

Holding a finger still for about half a second does the same for one tap: with a drawing tool it asks {{ui:Finish}} or {{ui:Cancel}} for what you draw, and with Select it adds the item under your finger to the selection or takes it out. Points and lines are easier to hit with a finger: PartCraft looks about twice as far round a tap as round a click.

**In the 3D view**

- One finger: turn the part.
- Two fingers: pinch to zoom, move together to pan. To turn with two fingers instead, set **Two fingers** to **Turn** in [PartCraft settings](topic:settings); three fingers then pan.
- Tap: pick a face, an edge or a plane. There is no hover highlight before you tap.

**In a sketch**

- Tap with a drawing tool to place each point: tap the start, then tap the end. Snapping happens where you lift your finger.
- Two fingers pinch and pan. Putting a second finger down cancels a drag the first finger began.
- To end a line chain, tap {{ui:Done}}, hold your finger still, or tap {{ui:Line}} again (or another tool) in the toolbar.
- With Select, tap to select; drag a point or line to move it; drag on empty space for a window. A second tap replaces the selection unless {{ui:Add}} is on (or you hold the finger still on the second item).
- To change a dimension, use **Edit** beside it in the right panel.

**The drawing sheet**

Tap to place and select symbols, and drag a symbol to move it. Pinch to zoom, move two fingers to pan, or drag one finger across empty paper. A second finger stops a symbol you were dragging, and it goes back.

**Typing numbers**

A tap with a finger or a pen on a value box opens our own **number pad** beside the box: digits, the decimal point, minus, `+ * / ( )`, Backspace (hold it to repeat), {{ui:Clear}}, {{ui:Next}} and {{ui:Enter}}. A box that takes a unit also has keys for it (mm and in, or the degree sign). It works in the value box on the model, in the Properties and Parameters boxes, in the sketch dimension box and in the Customize form.
- {{ui:Enter}} does what the Enter key does in that box. {{ui:Next}} takes the value and goes to the next value box, as Tab does.
- The first key replaces the value of a box you have just tapped. Tap in the box again to put the caret where you want it.
- {{ui:abc}} closes the pad and lets the device's own keyboard come for that box, for names, variables and formulas. The pad is back after you leave the box.
- The ✕ button, the Esc key or a tap outside the pad and the box closes it. Drag the bar at the top to move it; it stays there until you close the app.
- A mouse click never opens the pad.

{{ui:Number pad on touch}} in Settings chooses {{ui:Auto}}, {{ui:Always}} or {{ui:Never}}. With {{ui:Auto}}, typing on a real keyboard closes the pad and keeps it closed until you close the app.

**What still needs a keyboard**

- Names and other words, and variable names in an equation: use {{ui:abc}} on the pad.
- Keyboard shortcuts for tools: use the toolbar.
:::

## With a pen

In the lab build. A pen (stylus) hovers, picks and draws as a mouse does: what would be picked lights up while the pen is over it, a tap picks, and the side button is a right-click unless you [choose something else for it](topic:trackpad-and-touch#choose-what-the-pen-buttons-do). Three settings are under {{ui:Settings}}, **Pen**. This browser remembers them and a [settings profile](topic:settings#profiles) carries them.

- {{ui:The pen never turns the view}}: a drag with the pen does not turn, move or zoom the 3D view, whatever the mouse buttons are set to. A drag that starts on empty space draws a box, and the faces wholly inside it that face you are picked ({{key:Shift}} adds to faces already picked). The box picks faces only, and a face hidden behind another one can be among them. Fingers, the view cube, the keys and the wheel work as before. It starts on where the screen takes fingers, off otherwise.
- {{ui:Hold the pen still to open the right-click menu}} (off at the start): hold the pen on one spot for the time set under {{ui:After}} (0.4 to 1.5 seconds) and the menu a right-click would open there appears, in the 3D view, a sketch, a drawing sheet or the feature history. A ring fills while you hold. Moving more than a few pixels cancels it, and the lift picks and places nothing. While you draw, holding still does what a right-click does: in the lab it asks {{ui:Finish}} or {{ui:Cancel}}. With this off, a pen held still on the part opens the list of things behind each other, as a held mouse button does.
- {{ui:A quick back and forth switches Line to an arc}} ({{ui:Off}}, {{ui:Pen}} or {{ui:Pen and mouse}}; {{ui:Pen}} at the start): see [Draw a sketch](topic:sketch-basics). It is the {{key:G}} key done by hand.

### Choose what the pen buttons do

{{ui:Settings}} › {{ui:PartCraft}} › {{ui:Pen}} shows in one line what the pen's buttons do now. {{ui:Choose what the pen buttons do}} under it opens {{ui:Settings}} › {{ui:Global}} › {{ui:Input devices}} › {{ui:Pen}}, where they are set, for every app or for PartCraft alone:

- {{ui:Side (barrel) button}}: {{ui:What the app does (a right click)}} at the start.
- {{ui:Second barrel button}}, on pens that have two: {{ui:What the app does}} at the start. A second button reaches the browser as a middle button, or a mouse's Back or Forward button; all three count as this one.
- {{ui:Eraser end}}: {{ui:What the app does}} at the start. PartCraft itself does nothing with the eraser end, so choose a command, such as Delete.

Each can be {{ui:Nothing}}, {{ui:Fit everything in view}} or any command. A command runs once for each press, however long the button is held. It does what its toolbar button does: in a sketch with a tool open, {{ui:Undo}} takes back the last step and the tool stays open, as {{key:Ctrl+Z}} does, and a command that cannot run just then says why on the status line. A button pressed while the pen's tip is already touching does not run its command. Holding the pen still (above) still opens the menu, whatever the side button is set to.

The other pen settings: {{ui:The pen never turns the view}}, the hold and the back and forth are in the {{ui:Pen}} group described above; palm rejection, fingers that only move the view and tapping to undo are under {{ui:Settings}} › {{ui:General}} › {{ui:Pen and touch}} (see [Draw with a pen on a tablet](common:pen-and-touch)).

:::note
These were checked with pen input sent by a test browser, not with a real pen. Pens, drivers and browsers differ in what a button sends, and a button a driver has given to something else does not reach the app.
:::

## Small screens and phones

- At 1280 pixels or wider, the toolbar fits on one row.
- Between about 760 and 1100 pixels, the side panels get narrower.
- Below about 760 pixels (a phone, or a narrow window), the 3D view keeps the whole screen and the page does not scroll. The toolbar is one row under the title bar: swipe it sideways for more buttons. A bar at the bottom has {{ui:Tools}}, {{ui:Move}}, {{ui:Status}}, {{ui:Feature history}} and {{ui:Properties}}. Tap {{ui:Feature history}} or {{ui:Properties}} and that panel opens as a sheet over the view; only one sheet is open at a time, so tapping another button swaps it. Close a sheet with the X in its corner, by tapping its button again, or by tapping the 3D view.
- Menus ({{ui:Export}}, {{ui:Views}}) open across the width of the screen.

:::note
On iPhone there is no full screen mode in the browser; {{key:Ctrl+Shift+F}} and the screen-mode button switch only between normal and the bars hidden.
:::

A phone is fine for opening a part, turning it and checking its facts. Real modeling needs a bigger screen and a mouse or trackpad.

## Browsers

Current Chrome, Edge, Firefox and Safari run PartCraft on Windows, macOS and Linux, and on tablets and phones, as long as WebGL and WebAssembly are available. See [Browsers and computers](common:browsers).
