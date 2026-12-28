---
title: Instructions documents
summary: Turn views into step-by-step instructions: a cover page, one page per step with its picture, the parts it shows, notes, warnings and tools, and a parts list; saved as PDF or as one HTML page that prints well. Templates are files.
section: tasks
order: 165
keywords: illustrate, instructions, assembly instructions, service manual, steps, warning, tools, template, logo, pdf, html
---

Open the {{ui:Instructions}} section and click {{ui:Start instructions from the views}}: each view becomes a step, in the views' order.

For each step choose the {{ui:View}}, a {{ui:Title}}, the {{ui:Picture}} (as the view looks, line art, flat colors or shaded), whether to {{ui:List the parts this step shows}}, and type {{ui:Notes}}, {{ui:Warnings}} and {{ui:Tools}} (one a line). Steps move up and down; {{ui:Add step}} adds one from any view.

{{ui:A cover page}} and {{ui:A parts-list page at the end}} are on by default. {{ui:Save as PDF}} writes the pages; {{ui:Save as HTML}} writes one page that reads on a screen and prints one step a page.

A step made with {{ui:Make instructions}} in the assembly's Assemble view lists what that step adds (the pieces and fasteners, with counts), not everything its picture shows. Its picture has earlier pieces in gray and the new ones in color, pulled out part of the way. Other steps are as described above. See [Assemble](topic:assembly-bom-explode#assemble-the-build-order-step-by-step). Such a step also starts its notes with how the pieces go together (screws, snap, thread, press fit, slide, hinge pin), lists the wrench for standard hex screws and warns where the model gives a reason. What is read and what is only your choice: [How each step goes together](topic:assembly-bom-explode#how-each-step-goes-together).

## Templates

The {{ui:Template}} sets the paper, landscape or portrait, a logo (PNG or JPEG), the heading color and a footer line. {{ui:Save template}} writes it as a `.partcraft-template.json` file to use in other manuals with {{ui:Use a template…}}.
