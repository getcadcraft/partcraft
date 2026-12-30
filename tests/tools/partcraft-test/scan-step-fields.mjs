/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scan-step-fields.mjs — the keys of a step that readPart reads, per family of step kinds, taken from the reader's own
 * source (MW.1809). A family is one `case` group of readPart's switch. From its block the scan follows every function the
 * step is handed to, and collects what is read from it (`f.depth`, `f?.depth`, and `f[k]` over a written list of names).
 * test-MW.1809-schema.mjs holds the schema and the help topic to this list, so a new field cannot be left out of them.
 */
import fs from 'node:fs';

const NOT_KEYS = new Set(['type', 'id', 'name']);

export function scanStepFields(DEV) {
  const files = new Map();
  const load = (rel) => {
    if (!files.has(rel)) {
      const src = fs.readFileSync(DEV + rel, 'utf8');
      const imports = {};
      for (const m of src.matchAll(/^import \{([^}]*)\} from '(\.\/[^']+)';/gm)) for (const part of m[1].split(',')) {
        const [from, to] = part.trim().split(/\s+as\s+/);
        if (from) imports[to || from] = { file: m[2].slice(2), name: from };
      }
      files.set(rel, { src, imports });
    }
    return files.get(rel);
  };
  /** The parameter names and body of a function of a file, or null. */
  const fnOf = (rel, name) => {
    const { src } = load(rel);
    const m = new RegExp(`^(?:export )?(?:async )?function ${name}\\s*\\(|^(?:export )?const ${name} = (?:async )?\\(`, 'm').exec(src);
    if (!m) return null;
    let i = m.index + m[0].length, depth = 1;
    while (i < src.length && depth) { if (src[i] === '(') depth++; else if (src[i] === ')') depth--; i++; }
    const params = src.slice(m.index + m[0].length, i - 1).split(',').map((p) => p.trim().split(/[\s=]/)[0]);
    const end = /\n\}[;]?[^\n]*\n|\n(?=(?:export |function |const |\/\*\*))/.exec(src.slice(i));
    const first = src.slice(i, src.indexOf('\n', i));
    // a one-line function ends with its line
    const body = /\}\s*;?\s*(\/\/.*)?$/.test(first) || !/\{\s*(\/\/.*)?$/.test(first) && !end ? first : src.slice(i, end ? i + end.index + end[0].length : src.length);
    return { params, body };
  };

  const scan = (rel, text, v, out, seen) => {
    const code = text.replace(/\/\/[^\n'"`]*$/gm, '');
    for (const m of code.matchAll(new RegExp(`(?<![\\w.])${v}\\??\\.([A-Za-z_]\\w*)(?!\\w|\\s*\\()`, 'g'))) out.add(m[1]);
    for (const m of code.matchAll(/for \(const (\w+) of \[([^\]]*)\]\)/g)) {
      if (!new RegExp(`(?<![\\w.])${v}\\[${m[1]}\\]`).test(code)) continue;
      for (const s of m[2].matchAll(/'(\w+)'/g)) out.add(s[1]);
    }
    for (const m of code.matchAll(/(?<![\w.])([A-Za-z_]\w*)\(/g)) {
      // the arguments of this call, at the top level of its brackets
      let i = m.index + m[0].length, depth = 1, from = i; const args = [];
      for (; i < code.length && depth; i++) {
        const c = code[i];
        if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--;
        if ((c === ',' && depth === 1) || !depth) { args.push(code.slice(from, i).trim()); from = i + 1; }
      }
      const at = args.indexOf(v);
      if (at < 0) continue;
      const imp = load(rel).imports[m[1]];
      const file = imp ? imp.file : rel, name = imp ? imp.name : m[1];
      const key = `${file}:${name}:${at}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const fn = fnOf(file, name);
      if (fn && fn.params[at]) scan(file, fn.body, fn.params[at], out, seen);
    }
  };

  const part = load('part.js').src;
  const body = part.slice(part.indexOf('  for (const f of j.features) {'), part.indexOf('  part.seq = maxN + 1;'));
  const sw = body.slice(body.indexOf('    switch (f.type) {'), body.indexOf('\n    if (f.followWall'));
  const families = [];
  const heads = [...sw.matchAll(/^      case '\w+':(?:[ \t]*case '\w+':)*/gm)];
  for (let n = 0; n < heads.length; n++) {
    const block = sw.slice(heads[n].index, n + 1 < heads.length ? heads[n + 1].index : sw.length);
    const kinds = [...heads[n][0].matchAll(/case '(\w+)'/g)].map((m) => m[1]);
    const out = new Set();
    scan('part.js', block, 'f', out, new Set());
    families.push({ kinds, fields: [...out].filter((k) => !NOT_KEYS.has(k)).sort() });
  }
  // what every step may carry, read outside the switch
  const out = new Set();
  scan('part.js', body.replace(sw, ''), 'f', out, new Set());
  return { common: [...out].filter((k) => !NOT_KEYS.has(k)).sort(), families };
}
