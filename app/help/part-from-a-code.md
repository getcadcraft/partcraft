---
title: Part from a code
summary: Type an ordering code such as ISO 4017 M8x30 and get that part, with the code kept as its part number. A code template says how a code is read, and you can write one for your own generated parts.
section: tasks
order: 108
keywords: add-on template, ordering code, order code, designation, part number, template, code template, standard designation, spacer, generator, ISO 4017, M8x30, import, export, field, field view, code no longer matches
---

A designer types a standard designation such as `ISO 4017 M8x30` and gets that part at that size. A team that orders its own generated parts by a code of its own writes one small template, and the same line makes those parts too. The code is kept with the part and is its part number in the parts list and the bill of materials.

## Make a part from a code

1. Click {{ui:Part from a code}} in the File group.
2. Type or paste the code in {{ui:Code}}, for example `ISO 4017 M8x30`.
3. Under the line, every field the code holds is shown with its meaning and its value: here the size `M8` and the length `30`. Change a value in its box and the code line is written again. The line ignores capitals and extra spaces.
4. Click {{ui:Make part}}. The part opens at that size, like a part from [Open a standard part](topic:standard-parts) but at the length you typed.

If a field is wrong, the window says which one and what it allows: a thread the template does not have lists the threads; a length that is not in the standard's table lists the lengths the table has. If more than one template reads the same code, a list lets you choose the template.

The first templates are the standard designations of the standard parts PartCraft has: standard number, thread or bore, and the length where the standard has one, for bolts, screws, nuts, washers, pins, parallel keys and ball bearings. No maker's codes or catalogue tables are shipped; you write a template for a maker's scheme yourself (below).

## The code is the part number

The code is kept on the part, in its {{ui:Part number}} field. In an assembly the parts list shows it there, unless you typed another number in the list. Open {{ui:Part from a code}} again on the open part and its code is in the line: change the length to 40 and the part and its code change together.

A part you changed by hand afterwards, for example a length typed into the part's parameters, no longer matches its code. The parts list shows that number in italics with the words "The code no longer matches the part"; make the part again from its code, or write the code again.

## Write a template

Click {{ui:Templates…}} in the window. The editor holds a template as text (a small JSON file), a test line, and the fields the test code reads.

```
{ "cadcraft": "part-code-template", "v": 1, "name": "Spacer",
  "target": { "kind": "generator", "script": { "lang": "craft", "text": "…" } },
  "fields": [
    { "kind": "text", "text": "SP-" },
    { "kind": "number", "sets": "od", "min": 4, "max": 100, "unit": "mm" },
    { "kind": "text", "text": "-" },
    { "kind": "number", "sets": "bore", "min": 1, "max": 90 },
    { "kind": "text", "text": "-" },
    { "kind": "number", "sets": "len", "min": 1, "max": 200, "step": 1 },
    { "kind": "group", "fields": [ { "kind": "text", "text": "-" },
      { "kind": "choice", "sets": "mat", "options": [ { "code": "S", "value": "steel" }, { "code": "A", "value": "alu" } ] } ] } ] }
```

This reads `SP-12-6-20-A`: outside diameter 12, bore 6, length 20, material alu.

- **name**, and the **target**: a standard part (`{ "kind": "standard", "family": "iso4017" }`), a generator (the script is the text of a [generator](topic:write-a-generator), and each field's `sets` names one of its `@input` lines), or a part file with parameters (`{ "kind": "partfile", "part": … }` holds the text of a part file; each field's `sets` names a parameter of it, and the part is made with those values).
- **fields**, in the order of the code:
  - `text`: fixed text, the separators too.
  - `number`: `sets`, and optionally `min`, `max`, `step`, `unit`, `scale` (the digits in the code times the scale are the value), `decimals` (places always written) and `digits` (zero-padded width).
  - `choice`: `sets` and a list of `code` and `value`; the code text stands for the value, and the longest code that fits wins.
  - `group`: fields that may be left out as a whole when `"optional": true`; the writer leaves the group out when its values are absent.
- `spaces`: `flex` (default; spaces in fixed text match one or more spaces and the ends are trimmed) or `strict`. `caseSensitive`: false by default.
- A script in a template runs in the sandbox that Generated bodies use: no network, no files. Opening a file never runs its scripts; Make part does.

Type a test code on the test line: the fields it reads appear under it, or the message names the field and what it allows.

**Save in this file** keeps the template with the open part (it travels in the part file, and parts you make from a code carry it on); **Export** writes it as a file you can share, **Import** reads such a file. A saved template is listed in {{ui:Part from a code}} after the shipped ones. A file holds up to 40 templates.

## Templates from an add-on

An add-on that is on can bring templates of its own. The window then always shows the {{ui:Template}} list: the shipped templates and the ones saved in the file first, then a group for each add-on under the add-on's name.

- Pick a template in the list and, if the line does not already hold a code it reads, a starting code is written and its fields are shown. Change the fields, then click {{ui:Make part}}.
- A code typed in the line is read by the add-on templates too. If a shipped template or one in the file reads the same code, that one is chosen; pick the other in the list.
- The part is made as with any template and keeps the code as its part number. The add-on's templates are not saved as templates of the file.
- Switch the add-on off (Settings › Add-ons) and its templates leave the list. A part made earlier keeps its features and its code and still opens and rebuilds; opening {{ui:Part from a code}} on it then says no template reads the code until the add-on is on again.

For add-on authors: `api.codeTemplates.add(template)` (add-on API 1.9; check that `api.codeTemplates` exists) takes the template object described above and returns a function that takes it away. The template is checked like an imported file, and a bad one is refused with the reason. The target is a standard part or a generator with its script, and every field of a generator template must name one of the script's `@input` lines. A part file target is not accepted from an add-on.

## For an assistant

An assistant can list the templates, also those of add-ons that are on (`code_templates_list`), and read a code with them (`code_parse`); both change nothing. Making the part follows the same permission rules as the other part commands.

See also [Open a standard part](topic:standard-parts), [Write a generator](topic:write-a-generator) and [What is not built yet](topic:not-built-yet).
