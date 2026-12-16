---
title: The tool library
summary: Save the tools you use in the browser so every part can have them, and move tool libraries between computers as a JSON file.
section: tasks
order: 143
keywords: tool crib, cribs, tool sets, tool holder, holder, stickout, tool library, tools, export, import, JSON, save tools, T number, end mill, shop tools
---

Manufacture's **Tools** tab lists the tools of the part. Under **Tool library** you can keep your own tools beyond one part:

- {{ui:Save this tool}} adds the selected tool to **My saved tools**; {{ui:Save all of this part's tools}} adds all of them. My saved tools are kept in this browser and are there for every part. A tool you already saved (same kind, size, flutes and overrides) is not saved twice.
- {{ui:Add to this part}} takes the chosen saved tool into the part. If its T number is already used by another tool in the part, it gets the next free number and the panel says so. {{ui:Remove from my library}} drops it from the saved list (not from parts that already have it).
- {{ui:Export tools…}} writes the part's tools as a `.json` file; {{ui:Import tools…}} adds the tools of such a file to the part, with the same rules (a tool already there is skipped, a taken T number moves). The file holds sizes, flutes, materials, any [holder](topic:manufacture#tool-holders) and the feed and speed overrides you typed; it has no ids. Use it to move a shop's tools to another computer or to give them to a colleague.

If the browser would not keep the library (storage is off, or full), saving says so and **Export tools** is the way to keep a file. A file must be a PartCraft tool library of this version or older, with at most 500 tools of valid sizes; anything else is refused with the reason.

## Tool cribs

A crib is a name plus a set of tools, for example the tools that stay in one machine. **Tool cribs** on the {{ui:Tools}} tab keeps them in this browser, beside My saved tools.

- {{ui:Save this part's tools as a crib…}} asks for a name and keeps a copy of every tool of the part, with its holder. Router bits are not part of a crib. If the name is already used, PartCraft asks before it replaces that crib.
- {{ui:Add all to this part}} brings the chosen crib's tools in one step (one Undo). The same rules apply as for saved tools: a tool already there is skipped, and a taken T number moves to the next free one, which the panel reports.
- {{ui:Rename crib…}} and {{ui:Delete crib…}} change the list in this browser. Parts that already have the tools keep them.
- {{ui:Export crib…}} writes the crib as an ordinary tool library file, so {{ui:Import tools…}} can read it too. {{ui:Import a crib…}} adds such a file as a crib, named by the file's own name. A name already in use gets a number; nothing is overwritten.

Up to 50 cribs can be kept, each with at most 500 tools. If storage is off or full, saving says so.

## Router bits

In the lab. On the {{ui:Tools}} tab (in a new part, choose {{ui:New setup}} first), **Router bits (profile)** holds the bits that [Edge profile](topic:fillet-chamfer-shell#edge-profile-the-cut-of-a-router-bit) offers. It starts with a short list of common round sizes to edit. Pick a bit to change its name, sizes and shank diameter, choose a shape and {{ui:Add router bit}} to add one, or {{ui:Delete router bit}}. {{ui:Restore the starting list}} brings the first list back.

The bits are kept in this browser. {{ui:Export tools…}} writes your own router bits into the same file and {{ui:Import tools…}} adds them. A file with router bits cannot be opened by an older PartCraft, which says it is from a newer version.

The cutting speeds and chip loads that come with a tool are starting values; see [Make toolpaths and G-code](topic:manufacture).
