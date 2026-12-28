# @getcadcraft/partcraft

PartCraft parts from your own program: open a `.partcraft.json` part, read its steps and parameters, change, add, move and remove
steps, build it and write STEP, STL, 3MF or GLB. It runs in Node 20.19 or newer, in a module web worker and in a browser page.
The library reads and writes no files and makes no network calls of its own: your program hands it the bytes and saves the bytes.

## Install

    npm install ./getcadcraft-partcraft-0.16.0.tgz

## Node

```js
import fs from 'node:fs';
import { openPart } from '@getcadcraft/partcraft';

const part = await openPart(fs.readFileSync('block.partcraft.json'));
part.step('Block', 'extrude').set({ depth: 30 });
const built = await part.build();
console.log(built.volume, built.errors);
fs.writeFileSync('block.step', await part.export('step'));
fs.writeFileSync('block.usdz', await part.export('usdz'));   // Y up, for viewers on phones; usda and usdc are Z up; { up: 'y' | 'z' }
```

## A web worker

```js
import { newPart } from './node_modules/@getcadcraft/partcraft/lib/worker.js';
const part = await newPart('Plate');
part.extrude(part.sketch('top').rect(0, 0, 40, 20), 5, { name: 'Plate' });
postMessage((await part.build()).volume);
```

## A browser page

```html
<script type="module">
  import { openPart } from './node_modules/@getcadcraft/partcraft/lib/browser.js';
  const part = await openPart(await (await fetch('block.partcraft.json')).text());
  part.param('width').set(80);
  await part.apply();
  console.log(part.toJSON());
</script>
```

## Notes

- Changes wait until `await part.apply()`, `build()` or `export()`. They go in all together or not at all: a refused change
  throws a `PartError` that says which step and why, and leaves the part as it was. After a refusal take your step handles again.
- `part.build({ kernel })` takes `'exact'` (the default; falls back to the mesh kernel for a step it cannot build, and says so in
  `note`) or `'mesh'`.
- `runScript(text, { part })` runs a PartCraft TypeScript script. It is type-checked only when you pass the TypeScript compiler:
  `{ compiler: { ts, lib } }`. Your own program is checked against `index.d.ts` when you build it.
- Licence: Apache-2.0 (LICENSE). The kernels' licences are in THIRD_PARTY.md.
