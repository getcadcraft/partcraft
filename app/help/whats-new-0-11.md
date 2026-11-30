---
title: What's new in 0.11 (earlier)
summary: Manufacture gets 3D roughing and rest machining, 3+2 and 5-axis toolpaths, 4th-axis rotary finishing, turning on a lathe, probing for the work offset and posts with rotary, lathe and probing codes, plus a BimCraft element round trip.
section: start
order: 7
keywords: whats new 0.11, earlier release, whats new, what's new, 0.11, release notes, changelog, changes, version, new features, manufacture, cam, 3d rough, roughing, rest machining, 3+2, tilted, 4-axis, 5-axis, rotary, turning, lathe, face, groove, part off, thread, drill on center, probing, probe, work offset, post processor, post format, bimcraft element, part links, print stage, 3d print, assembly, 50 mb, assistant, cursor, dock, interface style, icons, theme
---

This is what changed in PartCraft in CadCraft Studio 0.11, compared with 0.10. The big part is Manufacture: roughing, multi-axis toolpaths, turning and probing.

## New

### Manufacture

- **3D roughing and rest machining.** {{ui:3D rough}} roughs the whole model level by level, and {{ui:Rest}} lets a smaller tool cut only where stock is left. See [3D roughing and rest machining](topic:rough-3d).
- **4- and 5-axis.** Tilted tool directions (3+2) on 4- and 5-axis machines, 5-axis finishing with the tool leaning as it cuts, and 4th-axis rotary finishing. See [4- and 5-axis machining](topic:multi-axis).
- **Turning.** Face, rough, finish, groove, part off, thread and drill on center, on a lathe. See [Turning on a lathe](topic:turning).
- **Probing.** A face, a side, a hole or a boss sets the work offset. See [Probing: find the part and set the work offset](topic:probing).
- **Posts** take rotary axes, lathe codes and probing in the editable post format. See [Post processors you can edit](topic:post-processors).

### Working with other apps

- **A BimCraft element sent to PartCraft**, designed and checked here, and saved back in step. See [Design a BimCraft element and save it back](topic:bim-element).
- **The 3D Print add-on's print stage** now works in PartCraft too.

## Fixed

- An assembly file over 50 MB was refused as "too big to be a part".
- PartCraft opened with `--app=partcraft` did not join the assistant link.
- The cursor hid behind pop-ups, vanished after Panel Schedule then V, and froze in full screen.

## In every app

- **One dock manager.** A ribbon set becomes a palette and back, and any tool group docks to an edge of the model, tabs, floats or takes its own window. See [Dock a group of tools beside the drawing, and bring your windows back](common:dock-tool-groups).
- **Arrange by dragging** and save it as your own layout, and each app keeps its own layout. See [Arrange your own layout and save your setups](common:layout-own).
- **Interface style** is the one name in {{ui:Settings}} for the choice of arrangement. See [Pick an interface style](common:interface-styles).
- **The command line** can sit in the status strip, float, take its own window or hide.
- **One set of icons** in every layout, and **sun and moon** buttons for the light and dark theme. See [One set of icons in every layout](common:icons-one-set) and [Light and dark: the sun and the moon](common:theme-light-dark).
- A menu or pop-up no longer falls off an edge of its panel or the window.

## Said plainly

- Check every toolpath in your own machine's simulator before you cut.
- The new tools were checked by automated tests in a browser, not yet by a person on a real project.
- Languages beyond English are machine drafts, and some words new in 0.11 are still English only.

For the version before this one, see [What's new in 0.10](topic:whats-new-0-10).
