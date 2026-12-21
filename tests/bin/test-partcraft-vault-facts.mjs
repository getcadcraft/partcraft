#!/usr/bin/env node
// 0.16 MW.1076: the PartCraft reader of the file list counts what the app's own save code wrote. Run: node bin/test-partcraft-vault-facts.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public_html/assets/apps/partcraft/dev') + '/';
const P = await import(DEV + 'part.js');
const A = await import(DEV + 'assembly.js');
const { vaultFacts } = await import(DEV + 'vault-facts.js');
let ok = 0, bad = 0;
const eq = (a, b, m) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { bad++; console.error('FAIL ' + m + ': ' + JSON.stringify(a) + ' != ' + JSON.stringify(b)); } };
const enc = (s) => new TextEncoder().encode(s);
const part = P.newPart('P1');
eq(vaultFacts('a.partcraft.json', enc(P.toJSON(part))), { objects: part.features.length, sheets: [] }, 'empty part');
part.features.push({ id: 'f9', type: 'sketch', name: 'Sketch', suppressed: false });
eq(vaultFacts('x/a.partcraft.json', enc(P.toJSON(part))).objects, JSON.parse(P.toJSON(part)).features.length, 'part steps = the features the save wrote');
eq(part.features.length >= 1, true, 'a step was added');
const asm = A.newAssembly('A1');
eq(vaultFacts('a.partcraft-asm.json', enc(A.toJSON(asm))), { objects: 0, sheets: [] }, 'empty assembly');
asm.instances.push({ id: 'i1', part: 'p1', name: 'x', place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] });
eq(vaultFacts('a.partcraft-asm.json', enc(A.toJSON(asm))).objects, 1, 'one placed part');
eq(vaultFacts('a.partcraft.json', enc('{ damaged')), null, 'damaged → null');
eq(vaultFacts('a.partcraft.json', enc('{"format":"partcraft"}')), null, 'no features → null');
eq(vaultFacts('a.txt', enc('hi')), null, 'other file → null');
console.log('partcraft vault facts: ' + ok + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
