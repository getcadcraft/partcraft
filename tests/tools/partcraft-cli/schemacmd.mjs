/* SPDX-License-Identifier: Apache-2.0 */
/**
 * partcraft schema — the part and assembly file formats as JSON Schema files, and a file checked against them. The schemas
 * and the check are the app's part-schema.js; the words come from lang/en.json.
 *
 *   partcraft schema                          print the part file's schema
 *   partcraft schema --out-dir <dir>          save partcraft-part.schema.json and partcraft-assembly.schema.json
 *   partcraft schema --check <file> [--json]  exit 0 when the file follows the format, else 1 with up to 20 places
 */
import fs from 'node:fs';
import path from 'node:path';

const SHOWN = 20;

export async function schemaCommand({ DEV, I18N, Usage, say, finish }, pos, opt) {
  if (pos.length || (opt.check !== undefined && opt['out-dir'])) throw new Usage('partcraft schema [--out-dir <dir>] | schema --check <file> [--json].');
  const S = await import(DEV + 'part-schema.js');
  const { t } = I18N;
  if (opt.check !== undefined) {
    const file = opt.check;
    let text, got;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { throw new Usage(`Cannot read ${file}: ${e.code === 'ENOENT' ? 'no such file' : e.message}`); }
    try { got = S.checkFile(text); } catch (e) { throw Object.assign(new Error(`${file}: ${e.message}`), { problem: true }); }
    const { kind, version, errors } = got;
    if (!errors.length) say(t('schema.cli.follows', { file, version }));
    else {
      say(t('schema.cli.differs', { file, count: errors.length }));
      for (const e of errors.slice(0, SHOWN)) say(`  ${e.path || t('schema.cli.whole')}: ${e.message}`);
      if (errors.length > SHOWN) say(t('schema.cli.more', { count: errors.length - SHOWN }));
    }
    finish(errors.length ? 1 : 0, { file, kind, version, errors: errors.slice(0, SHOWN), count: errors.length });
    return;
  }
  if (!opt['out-dir']) {
    const text = S.schemaText(S.partSchema());
    if (opt.json) { finish(0, { schema: S.partSchema() }); return; }
    say(text.trimEnd()); finish(0, {}); return;
  }
  fs.mkdirSync(opt['out-dir'], { recursive: true });
  const written = S.schemaFiles().map((f) => { const p = path.join(opt['out-dir'], f.name); fs.writeFileSync(p, f.text); return p; });
  say(t('schema.cli.wrote', { files: written.join(', ') }));
  finish(0, { written });
}
