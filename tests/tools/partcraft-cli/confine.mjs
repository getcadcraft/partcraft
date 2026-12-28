/* SPDX-License-Identifier: Apache-2.0 */
/**
 * confine.mjs — the inside of a `partcraft run --fresh` child. The parent (fresh.mjs) starts it with Node's permission switch and
 * hands the folders the script may use in PARTCRAFT_FRESH; before any script runs this takes away the ways to the network and puts
 * our own allow list in front of the script file calls (cs-lib-io.js), so a refusal names the path on every Node version.
 * These are limits set by this program on one computer. They are not a container.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

const NET = new Set(['net', 'tls', 'http', 'https', 'http2', 'dgram', 'dns', 'dns/promises', 'inspector', 'inspector/promises', 'cluster']);
const bare = (s) => String(s).replace(/^node:/, '');
const refuseNet = (what) => { throw new Error(`no network in --fresh mode (${what}).`); };

/** The real path of `p`: links followed as far as the path exists, the rest joined on. */
export function realish(p) {
  let cur = path.resolve(p);
  const rest = [];
  for (let hops = 0; hops < 64;) {
    try { return path.join(fs.realpathSync(cur), ...rest); } catch { /* does not exist, or may not be looked at */ }
    let link = null;
    try { link = fs.readlinkSync(cur); } catch { /* not a link */ }
    if (link !== null) { cur = path.resolve(path.dirname(cur), link); hops++; continue; }   // a link to a file that is not there yet
    const up = path.dirname(cur);
    if (up === cur) return path.join(cur, ...rest);
    rest.unshift(path.basename(cur));
    cur = up;
  }
  throw new Error(`${p}: too many links.`);
}
const inside = (p, root) => p === root || p.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

/** spec: { read: [paths], write: [paths], outBase?: dir that a script's relative writes go to } */
export function makeGuard(spec) {
  const read = spec.read.map(realish), write = spec.write.map(realish);
  return (name, mode, dir) => {
    const base = mode === 'write' && spec.outBase ? spec.outBase : dir || process.cwd();
    const real = realish(path.resolve(base, name));
    const list = mode === 'write' ? write : [...read, ...write];
    if (!list.some((root) => inside(real, root))) {
      const shown = path.isAbsolute(name) || name === real ? name : `${name} (${real})`;
      throw new Error(mode === 'write' ? `writing ${shown} is not allowed in --fresh mode: give --allow-write <folder> or --out-dir <dir>.`
        : `reading ${shown} is not allowed in --fresh mode: give --allow-read <folder>.`);
    }
    return real;
  };
}

/** Takes away the network: the web calls of the global object and the node network modules, however they are asked for. */
export function closeNetwork() {
  for (const k of ['fetch', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'WebSocketStream']) {
    try { Object.defineProperty(globalThis, k, { value: () => refuseNet(k), writable: false, configurable: false }); } catch { /* not there */ }
  }
  registerHooks({
    resolve(specifier, context, next) { if (NET.has(bare(specifier))) refuseNet(specifier); return next(specifier, context); },
  });
  const get = process.getBuiltinModule.bind(process);
  Object.defineProperty(process, 'getBuiltinModule', { value: (id) => (NET.has(bare(id)) ? refuseNet(id) : get(id)), writable: false, configurable: false });
  for (const k of ['binding', '_linkedBinding', 'dlopen']) {
    try { Object.defineProperty(process, k, { value: () => refuseNet('process.' + k), writable: false, configurable: false }); } catch { /* not there */ }
  }
}

export async function confine(spec, DEV) {
  closeNetwork();
  const IO = await import(DEV + 'cs-lib-io.js');
  IO.setFsGuard(makeGuard(spec));
}
