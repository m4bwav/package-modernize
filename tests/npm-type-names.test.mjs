// The "can be imported by name" test of templates/npm/test/package/shape.test.js, run on declaration files as bundlers write them.
// node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SHAPE = fileURLToPath(new URL('../skills/package-modernize/templates/npm/test/package/shape.test.js', import.meta.url));
const body = /test\('every type the declaration files use can be imported by name', async \(\) => \{\n([\s\S]*?)\n\}\);/u.exec(readFileSync(SHAPE, 'utf8').replaceAll('\r\n', '\n'))[1];
const AsyncFunction = (async () => {}).constructor;

// The names the template's test complains about.
async function nameless(declarations) {
  let found;
  await new AsyncFunction('read', 'assert', 'INTERNAL_TYPES', body)(async () => declarations, { deepEqual(actual) { found = actual; } }, []);
  return found;
}

const CASES = {
  'every export inline, no list at all': ['export interface Open {\n  a: number;\n}\nexport declare function f(): Open;', []],
  'no list: the compiler exports the rest too': ['interface Open {}\nexport declare function f(): Open;', []],
  'inline exports closed by an empty list': ['interface Secret {}\nexport declare function f(): Secret;\nexport {};', ['Secret']],
  'one list for all, a type under another name': ['interface A {}\ninterface B {}\ndeclare function f(a: A): B;\nexport { type A as Input, f as default };', ['B']],
  'class, enum and alias': ['declare abstract class C {}\ndeclare const enum E {}\ntype T = C | E;\ndeclare const t: T;\nexport { t };', ['C', 'E', 'T']],
  'export * closes the file': ['type T = 1;\nexport declare const t: T;\nexport * from "x";', ['T']],
  'an export assignment closes the file': ['interface T {}\ndeclare const t: T;\nexport = t;', ['T']],
  'a declaration in a comment': ['/**\nInstead of the\ntype Old = 1\n*/\nexport declare const t: 1;\nexport {};', []],
  'a string that looks like the start of a comment': ['type A = "image/*";\ninterface B {}\n/** Doc. */\nexport declare function f(a: A): B;\nexport {};', ['A', 'B']],
};

for (const [name, [declarations, expected]] of Object.entries(CASES)) {
  test(`types without a name: ${name}`, async () => {
    assert.deepEqual(await nameless(declarations), expected);
  });
}
