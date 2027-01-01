/*
TEMPLATE (package-modernize): the package-shape suite. Copy to test/package/shape.test.js, replace {{PACKAGE}} and {{OWNER}}, then edit
scripts/published-files.js (PUBLISHED_FILES, TARBALL_BUDGET) and the bare-engine smoke call for the package. Every assertion here guards a promise the plan made:
what ships, that the builds are portable, that require() and import see the same API.
*/
import assert from 'node:assert/strict';
import {exec} from 'node:child_process';
import {access, readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {PUBLISHED_FILES, TARBALL_BUDGET} from '../../scripts/published-files.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = file => readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
const packageJson = JSON.parse(await read('package.json'));

// What `npm pack` may contain, and the size budget: scripts/published-files.js, shared with scripts/check-tarball.mjs.

test('the tarball holds exactly the built files and the docs, and stays under the size budget', async () => {
  // --ignore-scripts: prepack would rebuild dist/ while the other test files are reading it.
  const stdout = await new Promise((resolve, reject) => {
    exec('npm pack --dry-run --json --ignore-scripts', {cwd: root, encoding: 'utf8'}, (error, output) => {
      if (error) {
        reject(error);
      } else {
        resolve(output);
      }
    });
  });
  const [packed] = JSON.parse(stdout);
  assert.deepEqual(new Set(packed.files.map(file => file.path)), new Set(PUBLISHED_FILES));
  assert.ok(packed.size < TARBALL_BUDGET, `the tarball is ${packed.size} bytes`);
});

test('package.json: entry points exist, no runtime dependencies, the Node floor', async () => {
  assert.equal(packageJson.type, 'module');
  assert.deepEqual(packageJson.exports, {
    '.': {import: './dist/index.mjs', require: './dist/index.cjs'},
    './package.json': './package.json',
  });
  assert.equal(packageJson.main, './dist/index.cjs');
  assert.equal(packageJson.module, './dist/index.mjs');
  assert.equal(packageJson.types, './dist/index.d.cts');
  for (const file of ['dist/index.mjs', 'dist/index.cjs', 'dist/index.d.mts', 'dist/index.d.cts']) {
    await access(new URL(`../../${file}`, import.meta.url));
  }

  // A runtime dependency needs a decision entry; the default is none.
  assert.deepEqual(packageJson.dependencies ?? {}, {});
  assert.equal(packageJson.engines.node, '>=20');
  assert.equal(packageJson.sideEffects, false);
  // Trusted publishing matches this URL exactly.
  assert.equal(packageJson.repository.url, 'git+https://github.com/{{OWNER}}/{{PACKAGE}}.git');
});

test('the builds use nothing Node-specific or browser-specific, so they run in browsers, Deno, Bun and workers', async () => {
  for (const file of ['dist/index.mjs', 'dist/index.cjs']) {
    const code = await read(file);
    assert.doesNotMatch(code, /\bnode:/u, `${file} imports a node: module`);
    assert.doesNotMatch(code, /\brequire\(/u, `${file} calls require()`);
    assert.doesNotMatch(code, /\bprocess\./u, `${file} uses process`);
    assert.doesNotMatch(code, /\bBuffer\b/u, `${file} uses Buffer`);
    assert.doesNotMatch(code, /\b__(?:dirname|filename)\b/u, `${file} uses __dirname or __filename`);
    assert.doesNotMatch(code, /\b(?:window|document)\b/u, `${file} uses a browser global`);
  }
});

test('the CommonJS build runs in a bare ECMAScript context, with no Node or browser globals', async () => {
  const context = vm.createContext({module: {exports: {}}});
  context.exports = context.module.exports;
  vm.runInContext(await read('dist/index.cjs'), context);
  const library = context.module.exports;
  // TEMPLATE: one call with a known answer, ideally a value from the golden capture of the old version.
  assert.equal(typeof library.default, 'function');
});

test('the declaration files need no Node types', async () => {
  for (const file of ['dist/index.d.mts', 'dist/index.d.cts']) {
    const types = await read(file);
    assert.doesNotMatch(types, /\bNodeJS\.|\bBuffer\b|node:|reference types=/u, file);
    assert.doesNotMatch(types, /sourceMappingURL/u, `${file} points at a declaration map that is not published`);
  }
});

// TEMPLATE: types that callers have no use for by name, each with its reason.
const INTERNAL_TYPES = [];

// A type in an exported signature is public already; without its name a caller has to dig it out with Parameters or ReturnType.
test('every type the declaration files use can be imported by name', async () => {
  const file = await read('dist/index.d.mts');
  const types = file.replaceAll(/^[\t ]*\/\*[\s\S]*?\*\//gmu, '');
  const declared = Array.from(types.matchAll(/^(?:declare\s+)?(?:abstract\s+)?(?:const\s+)?(?:class|enum|interface|type)\s+(?<name>[\w$]+)/gmu), match => match.groups.name);
  const exported = new Set(Array.from(types.matchAll(/^export\s+(?:type\s+)?\{(?<names>[^}]*)\}/gmu), match => match.groups.names)
    .flatMap(names => names.split(','))
    .map(name => /^\s*(?:type\s+)?(?<local>[\w$]*)/u.exec(name).groups.local));
  // Without a list, `export *` or an export assignment the compiler takes every declaration as exported, the ones without `export` too.
  const isClosed = /^export\s*(?:=|\*|default\s+[\w$]+;|(?:type\s+)?\{)/mu.test(types);
  assert.deepEqual(isClosed ? declared.filter(name => !exported.has(name)) : [], INTERNAL_TYPES);
});

test('the declaration files for ESM and CommonJS describe the same API', async () => {
  const [esm, cjs] = await Promise.all([read('dist/index.d.mts'), read('dist/index.d.cts')]);
  assert.equal(esm, cjs);
});
