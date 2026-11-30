/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Coupled physics add-on (0.12 EC.10, add-on API 1.3). The same file in every host; the app's own part is host.js.
 * Off until the person switches it on (Settings › Add-ons). The engine is lib/coupled (a byte-identical copy of the repo's lib/coupled) and the
 * panel is lib/emfields/panel.js, both copied by `node tools/emfields/sync.mjs`. Everything is calculated in the page; nothing is sent anywhere.
 */
import { mountPanel } from './lib/emfields/panel.js';
import { TOOLS, clean } from './lib/coupled/tools.js';
import { makeHost } from './host.js';

function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export function activate(api) {
  const host = makeHost(api), ctx = { api, host, panel: null, tools: TOOLS };
  api.ui.panelTab({
    id: 'sheet', title: api.t('physics.name'),
    render: (body) => {
      const root = document.createElement('div');
      root.setAttribute('data-physics-panel', '');
      body.append(root);
      ctx.panel = mountPanel(root, { ns: 'physics', tools: TOOLS, clean, t: api.t, storage: api.storage, download, status: host.status });
    },
  });
  window.ccPhysics = ctx;   // the tests and a lab pass reach the add-on here
  api.onDeactivate(() => { try { ctx.panel && ctx.panel.unmount(); } catch { /* the tab is gone already */ } if (window.ccPhysics === ctx) delete window.ccPhysics; });
}
