---
title: Post processors you can edit
summary: A post is a short text file that turns the toolpath into G-code for your control. Copy one of the built-in posts, change the lines you need (line numbers, tool change, home moves, end code), see the G-code it writes as you type, and keep it with the part.
section: tasks
order: 141
keywords: conversational, Heidenhain, Klartext, BEGIN PGM, CYCL DEF, machine, post, post processor, postprocessor, G-code, NC, GRBL, LinuxCNC, edit post, custom post, cpost, tool change, M6, G43, canned cycle, line numbers, modal, event, variable
---

The same toolpath has to be written differently for different controls: line numbers or none, `M6` or a pause, `G28` or `G53`, `M30` or `M2`. A **post** is the short text that says how. PartCraft's four built-in G-code and conversational posts (Fanuc-style, GRBL, LinuxCNC and the Heidenhain-style conversational post) are written in this format, so a post of your own can start as a copy of one of them.

Check the output in your machine's own simulator before cutting, and run it in the air above the stock first. The built-in posts write exactly what they wrote before this format existed (the tests compare their output byte for byte on hundreds of programs), but nothing here has been proven on your machine, and a post you change is yours to prove.

## Make one

In Manufacture, under **Post**:

- {{ui:Edit post…}} on a built-in control opens **your own copy** of it. On one of your own posts it opens that post.
- {{ui:New post…}} starts from a small blank post with every event in it.
- {{ui:Import post file…}} reads a `.cpost` text file (the file you get from **Save as a file…** in the editor).

The editor shows the text, a line that says whether it reads (and which line is wrong), and the G-code the post writes, as you type. **Preview with** chooses a small sample program that runs every event, or this part's own program. {{ui:Save}} keeps the post in the part's file (up to 20 posts) and chooses it as the control. Posts travel with the part; to use one in another part, save it as a file and import it there.

## The machine picks the post

On the **Setup** tab, {{ui:Machine}} lists ready machines: a generic three-axis mill (the GRBL-style G-code post), a three-axis mill with a Fanuc-style control, a three-axis mill with a Heidenhain-style conversational control, and a lathe with a Fanuc-style control. Choosing one **sets the Post row and the rotary axes** for you (it leaves your spindle speed, rapid speed and tool-change time alone), and the part remembers the choice. {{ui:My own settings}} means nothing is chosen and the Post row is yours, as before. You can still pick another post for one program in the Post row. A lathe post on a mill machine, or a mill post on a lathe machine, is refused with a message. Switching back to the generic mill puts the G-code post back and the program is the one it was.

A machine you save in {{ui:Your machines}} (Setup tab, see [Manufacture](topic:manufacture#your-machines)) carries a **default post**. Choosing the machine sets the Post row to it; you can still change the post afterwards.

## The conversational post

**Conversational control, Heidenhain-style (.h)** writes a program in plain-language blocks, written from the control maker's published programming manual:

- `0 BEGIN PGM <name> MM` first and `END PGM <name> MM` last, then `BLK FORM 0.1 Z` and `0.2` with the corners of the stock box.
- A line counter that starts at 0 and counts every line (comments too), with no letter.
- `TOOL CALL <n> Z S<rpm>` for each tool (the tool length comes from the control's tool table), `M3`, `M5`, `M8`, `M9`, and `M30` at the end.
- Moves as `L X+10.5 Y-3 Z+2 R0 FMAX` (rapid) and `L ... R0 F300` (feed). Numbers carry their sign. The tool centre is written, so only `R0` is used.
- An arc as two lines: `CC X+40 Y+20` (centre), then `C X+50 Y+20 DR+` (end, with `DR+` counter-clockwise or `DR-` clockwise). A full circle ends where it started. An arc that also changes the height is written as short lines.
- Drilling as `CYCL DEF 200 DRILLING` (plain drilling) or `CYCL DEF 203 UNIVERSAL DRILLING` (pecking and chip breaking) with its `Q` values, then each hole as a position with `M99`. Depth and clearances are measured from the top of the hole. A hole of another depth gets its own cycle definition. Dwell is 0 unless the operation sets one. Tapping is `CYCL DEF 207`, reaming and boring out at the feed `201`, boring with the spindle stopped `202` (see [Tap, ream and bore](topic:manufacture#tap-ream-and-bore)).
- No rotary moves, turning or probing: a program that needs them is refused and the message names the event the post lacks.

The program is in millimetres (`MM`). It does not move the tool home at the end: add that to a copy of the post for your machine.

## What a post looks like

```
post mymill
name My mill (.nc)
extension nc
line-numbers off
decimal-point no
canned-cycles no
modal motion G0 G1 G2 G3

on start
  comment Program {program}: {name}
  emit G21 G90 G17
end

on tool-change
  emit T{tool.number} M6
end

on rapid
  if moved
    emit G0~ X{x}~ Y{y}~ Z{z}~
  end
end
```

Lines starting `//` and blank lines are ignored. At the top come the settings; then one `on <event>` block for each event, closed with `end`. An event you leave out writes nothing.

| Setting | Meaning |
|---|---|
| `post <id>` | The post's id: letters, digits, `-` and `_` |
| `name <text>` | What the Control list shows |
| `extension <ext>` | The file extension: nc, ngc, tap … |
| `line-numbers 10` / `off` | `N10`, `N20` … on every `emit` line, or none |
| `decimal-point yes` / `no` | `10.` instead of `10` (comments never carry the point) |
| `canned-cycles yes` / `no` | `no`: holes are written as the G0/G1 moves they stand for |
| `dwell-cycles drill peck chipbreak` | The canned cycles this post can give a wait at the bottom, with `dwell.s` (seconds) or `dwell.ms` (milliseconds) in the `cycle-start` and `cycle-hole` events; both are empty with no wait. A cycle not named is written out, with the `dwell` event at the bottom |
| `hole-cycles tap ream bore borestop` | Which of the hole-finishing cycles this post writes; `cycle.kind` is then that word (`borestop`: the boring bar leaves at rapid with the spindle stopped). With a tap come `cycle.pitch` (mm), `cycle.spitch` (negative for left hand) and `cycle.left`. A post that does not name `tap` refuses a tapping operation; ream and bore are then written as moves. `dwell-cycles` may also name `ream`, `bore` and `borestop` |
| `modal <group> <words>` | Words of a group (`modal motion G0 G1 G2 G3`) that are written only when they change |
| `line-numbers <step> [from N] [bare] [all]` | A line counter: `from 0` starts at 0, `bare` writes the number alone (no `N`), `all` counts raw and comment lines too |
| `helical-arcs lines` | An arc that also changes the tool-axis position is written as short lines (`arcs`, the default, keeps it an arc) |

## Events

They run in this order for a program: `start`; then for each operation `operation`, `tool-change` (when the tool changes), `spindle` (when the speed changes), `approach` (the move up to the first point, before the first rapid), `coolant-on`, then its moves as `rapid`, `feed` and `arc`, and each canned cycle as `cycle-start`, one `cycle-hole` per hole and `cycle-end`; at last `end`.

More events, for what goes beyond three axes (a post without the event refuses such a program and names the event it lacks):

| Event | When | Its variables |
|---|---|---|
| `index` | Before an operation whose tool direction differs from the last one, and before the first operation on a machine with rotary axes | `rot.a`, `rot.b`, `rot.c` (the positions to go to; empty for an axis the machine does not have), `first.x`, `first.y`, `first.z` |
| `rapid-rotary`, `feed-rotary` | The moves of an operation whose rotary axes move while it cuts | `x`, `y`, `z`, `rot.a`, `rot.b`, `rot.c`, `f`, `rot.moved`, `inverse` (yes when the feed must be inverse time), `invf` (1/minutes) |
| `rotary-end` | After such an operation | |
| `probe-move` | A move that stops when the probe trips | `x`, `y`, `z`, `f`, `probe.n` (1 to 4), `probe.axis` (x, y or z), `probe.k` (1, 2 or 3) |
| `probe-set` | After the touches of one probing cycle | `probe.kind` (`"z"`, `"x"`, `"y"` or `centre`), `probe.action` (`set` or `measure`), `probe.expect`, `probe.cx`, `probe.cy` |
| `thread` | A threading move on a lathe | `x`, `z`, `thread.lead` |
| `dwell` | The wait at the bottom of a hole that is written out as moves (a post without the event refuses such a program) | `dwell.s`, `dwell.ms` |

Also for every event: `kin` (none, a, b, ac, bc), `rotary` and `tcp` (yes or no, from the machine in Setup), `pivot.x`, `pivot.y`, `pivot.z`, the operation's `op.tilt` and `op.turn`, and on a lathe `spin.mode` (css or rpm), `spin.css`, `spin.max` and `tool.nose`. A letter word whose value is empty, such as `A{rot.a}` on a machine with no A axis, is left out of the line. Compare with x, y and z as text in quotes (`if probe.kind == "z"`): bare, they are the move's coordinates.

A [Manual G-code](topic:manufacture#your-own-g-code-between-operations) step fires no event of a post: its name is written as a comment in the style of your `operation` lines (`;` or brackets) and its lines as typed. Before the next operation the engine forgets what was last written, writes again the lines of `start` that hold only setting G words (such as `G54`, not a move), and runs `tool-change` again; `previous` is then yes only when the tool differs.

Two more lines at the top of a post make it a lathe post: `machine lathe` (it then writes X and Z only, and refuses milling paths as a milling post refuses turning paths) and `lathe-x diameter` or `lathe-x radius`.

Each event can use the variables of its own kind of move, written `{name}`: the program (`name`, `program`, `setup.axis`, `setup.origin`, `setup.coolant`), the stock (`stock.kind`, `stock.d`, `stock.sx`, `stock.sy`, `stock.sz`, `stock.minx` … `stock.maxz`), the tool (`tool.number`, `tool.desc`, `tool.kind`, `tool.d`, `tool.flutes`, `tool.fluteLen`), the operation (`op.name`, `op.type`), `rpm`, the point of a move (`x`, `y`, `z`, `f`, and `moved`: true when an axis changed), arcs (`arc.g` 2 or 3, `arc.i`, `arc.j`, `arc.cx`, `arc.cy`) and holes (`hole.x`, `hole.y`, `hole.z`, `hole.r`, `hole.q`, `hole.return`, `hole.first`, `cycle.kind`, `cycle.init`, `feed`). The editor's **Events and variables** list shows which event sees which. State you can read and set: `cool`, `offset`, and `at.x`, `at.y`, `at.z`, `at.f` (the last values written).

## Statements

| Statement | What it does |
|---|---|
| `raw TEXT` | A line exactly as typed (no line number) |
| `comment TEXT` | `(TEXT)` with non-ASCII and brackets taken out |
| `emit WORD WORD …` | A line of words; words that come out empty are left out; no words, no line |
| `word WORD …` | Add words to the line being built; a bare `emit` ends it |
| `if EXPR` … `else` … `end` | Conditions: `a == b`, `a != b`, `not a`, `a and b`, `a or b`, `a??b` (a, else b) |
| `for tool in tools` … `end` | Once for each tool the program uses |
| `set NAME EXPR` | Remember a value (`set offset tool.number`) |
| `reset NAME …` | Forget modal words (a group, an address letter like `Z`, or `at.z`) |
| `do rapid X Y Z` | Run the `rapid` event for a point |

A word is typed text with `{variable|filter}` holes. The filters are `upper`, `lower`, `pad:N` (zero fill), `cut:N` (first N characters), `safe` (comment-safe ASCII), `int`, `ident` (letters, digits and `_` only, for a program name), and for numbers `sign` (an explicit sign: `+10.5`, `-3`, `+0`) and `dec:N` (at most N decimals, 0 to 6, zeros at the end dropped; `dec:0` is a whole number). A modal letter word takes them too: `X{x|sign}~`. A word ending `~` is **modal**: it is written only when it differs from what was last written (`G1~`, `X{x}~`). A word ending `~!` is written every time and still remembered. A name that is not a variable is plain text (`G81`, `mist`). Numbers are rounded to 0.001 mm and written without trailing zeros.

## What a post cannot do

It decides how the moves are written, nothing more. It cannot change a toolpath, order operations, split an arc, add an axis, know your machine's travel or kinematics, or do arithmetic on coordinates (there is no `+`). The rotary positions themselves come from the machine described in Setup, not from the post: a post can change their sign or their letters, not the kinematics. Tool-life and subprogram cycles are not built. A `.cps`-style post file from another program cannot be loaded: this is a different, simpler format.
