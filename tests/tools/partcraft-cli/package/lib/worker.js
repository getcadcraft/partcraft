/* SPDX-License-Identifier: Apache-2.0 */
/**
 * worker.js — the package in a web worker (a module worker). Import the functions as anywhere, or start this file as a worker and
 * talk to it: postMessage({ id, call: 'openPart' | 'newPart', args }) and then { id, call: 'part', args: [method path, ...args] },
 * { id, call: 'runScript', args: [source] }. Answers: { id, value } or { id, error }.
 */
export * from './api.js';
import * as api from './api.js';

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let part = null, chain = Promise.resolve();
  self.addEventListener('message', (ev) => {
    const { id, call, args = [] } = ev.data || {};
    if (id === undefined || !call) return;
    chain = chain.then(async () => {
      let value = null;
      if (call === 'configure') api.configure(args[0]);
      else if (call === 'openPart' || call === 'newPart') { part = await api[call](...args); value = { name: part.name }; }
      else if (call === 'runScript') value = await api.runScript(args[0], { part });
      else if (call === 'part') {
        // args: ['build'] · ['export', 'step'] · ['step', 'Block', { set: [{ depth: 30 }] }]
        const [name, ...rest] = args;
        if (name === 'step') { const h = part.step(rest[0]); for (const [m, a] of Object.entries(rest[1] || {})) h[m](...a); value = null; }
        else if (['apply', 'build', 'export', 'toJSON', 'steps', 'params'].includes(name)) value = await part[name](...rest);
        else throw new Error('Unknown part call: ' + name);
        if (name === 'steps') value = value.map((s) => ({ id: s.id, name: s.name, kind: s.kind, suppressed: s.suppressed }));
        if (name === 'params') value = value.map((p) => ({ ...p }));
      } else throw new Error('Unknown call: ' + call);
      self.postMessage({ id, value });
    }).catch((e) => self.postMessage({ id, error: e.message }));
  });
}
