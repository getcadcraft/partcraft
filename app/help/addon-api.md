---
title: Write an add-on for PartCraft: assistant tools
summary: For add-on authors and the people who use add-ons - an add-on can offer its own tools to a connected assistant, and only after you allow it.
section: reference
order: 38
keywords: add-on, addon, api, assistant tools, tools, grant, permission, allow, revoke, developer, mcp, 1.6
---

## Assistant tools from an add-on

An add-on can offer tools of its own to the assistants and scripts you allow in Settings › Assistants. Each tool is named `addon_<add-on id>_<name>`. The first one in PartCraft is `exact_summary` of the Exact Solids add-on (whether the open part was last built as an exact solid, how many faces it has).

- Nothing is offered until you allow it: {{ui:Settings}} › **Add-ons** › **Assistant tools from add-ons** lists every add-on that offers tools, with the tool names, and a box to tick for each.
- Your choice is kept in this browser, for that add-on and that version. When the add-on is updated, or its package changes between signed and unsigned, it is not offered again until you tick it again.
- Unticking takes the tools away at once. Switching the add-on off takes them away too.
- Settings › Assistants still decides whether assistants may connect at all and what they may do: an edit tool from an add-on needs the same permission as any other edit.
- What a tool answers may hold text from your file, so it is always marked as untrusted.

## Return a card

A tool can answer with a `card` beside its other values. The Ask box draws it under the tool step: the person sees it, and the model reads the rest of the result without it. `exact_summary` of the Exact Solids add-on does this. Needs add-on API 1.10; an older host hands the card to the assistant as plain values.

```js
return { faces: 6, card: {
  title: 'Exact build',                       // needed
  rows: [['Exact solid', 'Yes']],             // name and value
  table: { head: ['Counted', 'Number'], body: [['Faces', '6']] },
  picture: { mime: 'image/png', data: base64 },
} };
```

- Text only: give numbers as strings. Markup is shown as the characters typed, and any other field (links, buttons, HTML) is dropped.
- At most: title 80 characters, 12 rows, a table of 6 columns by 20 lines, 60 characters in a cell, one PNG or JPEG picture up to 300 KB of base64, one card for each result. A card over a limit is cut, and says so.
- The box names your add-on on the card. A card's picture is kept only while the page is open.
- Use your language file (`api.t`) for the words on the card.

## Ask the person's assistant

An add-on whose manifest lists `assistant` in `permissions` can put a question to the assistant the person set up for the Ask box, with `api.assistant.ask(text)`. Call it only when the person presses a button for it. The question shows in the Ask box history and runs under the same permissions and limits.

```js
const r = await api.assistant.ask('What should I check before I send this out?');
if (r.state === 'answer') show(r.text);
else if (r.state === 'waiting') r.onAnswer((a) => show(a.text || a.message));
else if (r.state === 'none') show('No assistant is set up.');
else show(r.message);
```

`waiting` means a connected AI app has not picked the question up yet. The answer is plain text: show it as text, never as HTML. A question longer than `api.assistant.limit` (2,000 characters) is cut. Ask `typeof api.assistant?.ask === 'function'` first, so your add-on still works in an older version.

## Write it in TypeScript

This is in the lab build. The types of the add-on API are in `https://getcadcraft.com/assets/scripts/addon-api.d.ts`: one interface for every app (`BimcraftAddonApi`, `PartcraftAddonApi`, `AddonApi` for the calls all apps share and so on), and the manifest. The guide's `template-ts/` folder is a starter add-on that uses them: `npm run check` lists type errors as `file:line:col message`, `npm test` tries it without the app, and `npm run pack` turns it into JavaScript and makes the zip. A packed add-on is plain JavaScript like any other.

While you develop, PartCraft can load the `.ts` files themselves. It needs **developer mode** (in the console: `localStorage.setItem('cc-addons-dev', '1')`, then reload; remove the key to switch it off again) and a package that is not signed:

```js
await ccAddons.installPackage({ manifest: { ...manifest, entry: 'main.ts' }, files: { 'main.ts': '…', 'lib/more.ts': '…' } });
```

Reload after adding it. The TypeScript compiler is downloaded at that moment, and only then. Type errors do not stop the add-on: they are listed under its name in {{ui:Settings}}, then **Add-ons**, as `file:line message` (the first 20). Outside developer mode a `.ts` add-on is refused: TypeScript add-ons are packed to JavaScript before they are added.

## For add-on authors

Ask for add-on API 1.6, or check `api.tools` before using it, so the add-on still works in an older version:

```js
if (api.tools) api.tools.add({ name: 'count', title: 'Count things', group: 'read', description: 'Counts things. Changes nothing.', run: () => ({ count: 3 }) });
```

- `api.tools.add` takes `name` (lower case letters, digits and `_`), `description`, `group` (`read`, `edit`, `save` or `export`), an optional `title` and `inputSchema`, and `run(args)`. It returns a function that takes the tool away.
- An edit tool changes the part through `part.commit`, so each change is an undo step like any other.
- `api.tools.granted()` tells your add-on whether the person has allowed its tools, so it can say so in its own panel.
- An add-on can also bring code templates to [Part from a code](topic:part-from-a-code#templates-from-an-add-on): ask for add-on API 1.9 or check `api.codeTemplates`, then `api.codeTemplates.add(template)` returns a function that takes the template away. A bad template is refused with the reason, and a part file target is not accepted.
- An add-on can give the [Braille tool](topic:braille) its contracted grade: check `api.braille`, then `api.braille.translator(translate)`, where `translate(text)` returns (or resolves to) `{ ok, cells, why }` with `cells` as lines of cells, each cell its raised dots 1 to 6. It returns a function that takes the translator away.
- The rest of the add-on API is described in the public guide at `https://github.com/getcadcraft/addons` (`docs/GUIDE.md`).
