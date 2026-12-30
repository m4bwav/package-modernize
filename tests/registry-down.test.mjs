// What the npm scripts say when the registry does not answer. No network: each test runs a registry of its own.
// node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = resolve(dirname(fileURLToPath(import.meta.url)), '../skills/package-modernize/scripts');
const GIT_BASH = 'C:/Program Files/Git/bin/bash.exe'; // plain `bash` on Windows can be the one of WSL
const bash = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';

const pkg = (name, latest, next, more = {}) => ({
  name, 'dist-tags': next ? { latest, next } : { latest },
  versions: Object.fromEntries([...new Set([latest, next].filter(Boolean))].map((version) => [version, { name, version, dist: { tarball: 'http://127.0.0.1/x.tgz', shasum: '0' }, ...more }])),
  time: { created: '2020-01-01T00:00:00.000Z', modified: '2020-01-01T00:00:00.000Z', [latest]: '2020-01-01T00:00:00.000Z' },
});
const PACKAGES = { 'next-only': { name: 'next-only', 'dist-tags': { next: '1.0.0-rc.1' }, versions: { '1.0.0-rc.1': { name: 'next-only', version: '1.0.0-rc.1' } } }, empty: {}, old: pkg('old', '1.0.0', null, { deprecated: 'use fresh' }), fresh: pkg('fresh', '1.0.0', '2.0.0-beta.1'), stale: pkg('stale', '2.0.0', '2.0.0-beta.1'), 'has-deps': pkg('has-deps', '1.0.0', null, { dependencies: { fresh: '^1.0.0', down: '^1.0.0' } }) };

async function run(script, args, cwd) {
  const server = createServer((req, res) => {
    const name = decodeURIComponent(req.url.slice(1).split('?')[0]);
    const status = name.startsWith('down') ? 503 : name.startsWith('private') ? 401 : PACKAGES[name] ? 200 : 404;
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(PACKAGES[name] ?? { error: 'no' }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const cache = mkdtempSync(join(tmpdir(), 'pm-npm-'));
  // The proxy keeps curl and gh off the network
  const env = { ...process.env, npm_config_registry: `http://127.0.0.1:${server.address().port}`, npm_config_fetch_retries: '0', npm_config_cache: cache,
    npm_config_noproxy: '127.0.0.1', NO_PROXY: '127.0.0.1', HTTPS_PROXY: 'http://127.0.0.1:9', GIT_TERMINAL_PROMPT: '0' };
  const p = spawn(bash, [join(SCRIPTS, script).replaceAll('\\', '/'), ...args], { env, cwd });
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  const code = await new Promise((r) => p.on('close', r));
  server.close();
  rmSync(cache, { recursive: true, force: true, maxRetries: 5 });
  return { code, out };
}

test('check-next-tag: only E404 is "not found", and no answer is not "no stale tag"', async () => {
  let r = await run('check-next-tag-npm.sh', ['fresh']);
  assert.equal(r.code, 0, r.out);
  r = await run('check-next-tag-npm.sh', ['fresh', 'nobody-has-it']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /nobody-has-it: not found/);
  r = await run('check-next-tag-npm.sh', ['down', 'fresh', 'private']);
  assert.equal(r.code, 2, r.out);
  assert.doesNotMatch(r.out, /not found/);
  assert.match(r.out, /down: NOT CHECKED, npm said E503/);
  assert.match(r.out, /NOT CHECKED: 2 of 3 packages/);
  r = await run('check-next-tag-npm.sh', ['down', 'stale']);
  assert.equal(r.code, 1, 'a stale tag is the finding');
  assert.match(r.out, /STALE: next 2\.0\.0-beta\.1 < latest 2\.0\.0/);
  assert.match(r.out, /NOT CHECKED: 1 of 2 packages/);
});

test('survey-npm: no answer ends it, and a dependency is never called "error"', async () => {
  let r = await run('survey-npm.sh', ['down', 'o/r']);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /NOT SURVEYED: npm said E503/);
  assert.match(r.out, /survey-github\.sh o\/r/);
  assert.doesNotMatch(r.out, /no runtime dependencies|error: wanted/);
  r = await run('survey-npm.sh', ['has-deps', 'o/r']);
  assert.match(r.out, /fresh: wanted \^1\.0\.0, latest 1\.0\.0 \(modified 2020-01-01\)/);
  assert.match(r.out, /down: wanted \^1\.0\.0, latest NOT READ \(npm said E503/);
  assert.equal(r.out.match(/^down: /gm).length, 1);
  r = await run('survey-npm.sh', ['fresh', 'o/r']);
  assert.match(r.out, /\(no runtime dependencies\)/);
  r = await run('survey-npm.sh', ['nobody-has-it', 'o/r']);
  assert.match(r.out, /nobody-has-it is not on the registry/);
  assert.doesNotMatch(r.out, /no runtime dependencies/);
});

test('verify-registry: no answer is no verdict, and a version that is not there is not "not deprecated"', async () => {
  let r = await run('verify-registry-npm.sh', ['down', '1.0.0']);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /NOT CHECKED: npm said E503/);
  assert.doesNotMatch(r.out, /PASS|not found/);
  r = await run('verify-registry-npm.sh', ['old', '1.0.0']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL  1\.0\.0 is deprecated: "use fresh"/);
  assert.doesNotMatch(r.out, /not deprecated/);
  for (const args of [['fresh', '9.9.9'], ['nobody-has-it', '1.0.0']]) {
    r = await run('verify-registry-npm.sh', args);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /not found/);
    assert.doesNotMatch(r.out, /PASS/);
    assert.match(r.out, /NOT VERIFIED/);
  }
});

test('preflight: a tag is free only when origin said so', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pm-git-'));
  const git = (cwd, ...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  git(dir, 'init', '-q', '--bare', '-b', 'main', 'origin.git');
  git(dir, 'clone', '-q', 'origin.git', 'work');
  const work = join(dir, 'work');
  git(work, 'checkout', '-q', '-B', 'main');
  writeFileSync(join(work, 'package.json'), '{}');
  git(work, 'add', '.');
  git(work, 'commit', '-qm', 'x');
  git(work, 'push', '-q', '-u', 'origin', 'main');
  let r = await run('preflight-tag-npm.sh', ['1.0.0', '.'], work);
  assert.match(r.out, /PASS  tag v1\.0\.0 is free/);
  assert.doesNotMatch(r.out, /did not answer/);
  git(work, 'tag', 'v1.0.0');
  git(work, 'push', '-q', 'origin', 'v1.0.0');
  git(work, 'tag', '-d', 'v1.0.0');
  r = await run('preflight-tag-npm.sh', ['1.0.0', '.'], work);
  assert.match(r.out, /FAIL  tag v1\.0\.0 already exists/);
  git(work, 'tag', '-d', 'v1.0.0'); // the fetch brought it back
  git(work, 'remote', 'set-url', 'origin', join(dir, 'gone.git'));
  r = await run('preflight-tag-npm.sh', ['1.0.0', '.'], work);
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.out, /is free$/m);
  assert.match(r.out, /FAIL  origin did not answer/);
  assert.match(r.out, /FAIL  tag v1\.0\.0: not known whether it is free/);
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

test('nuget.org: no answer is not a missing package', async () => {
  let r = await run('survey-nuget.sh', ['NUnit', 'o/r']); // the proxy of run() is a dead end
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /NOT SURVEYED: api\.nuget\.org gave no answer/);
  assert.doesNotMatch(r.out, /not on nuget\.org|parse failed/);
  const env = { ...process.env, HTTPS_PROXY: 'http://127.0.0.1:9', https_proxy: 'http://127.0.0.1:9' };
  const p = spawnSync(process.platform === 'win32' ? 'python' : 'python3', [join(SCRIPTS, 'nuget-latest.py'), 'NUnit'], { env, encoding: 'utf8' });
  assert.equal(p.status, 2, p.stdout + p.stderr);
  assert.match(p.stdout, /NUnit +NOT READ, nuget\.org gave no answer/);
});

test('check-next-tag: a record without dist-tags is not "no stale tag"', async () => {
  const r = await run('check-next-tag-npm.sh', ['fresh', 'next-only', 'empty']);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /next-only: NOT CHECKED, npm showed no dist-tags/);
  assert.match(r.out, /empty: NOT CHECKED/);
  assert.match(r.out, /NOT CHECKED: 2 of 3 packages/);
});

test('nuget-latest: only prereleases, and JSON that is no index', () => {
  const stub = `
import io, json, runpy, sys, urllib.request
page = lambda *v: {"items": [{"items": [{"catalogEntry": {"version": x, "published": "2020-01-01T00:00:00Z", "listed": l}} for x, l in v]}]}
A = {"pre": page(("0.1.0-beta", True), ("0.2.0", False)), "bad": {}, "list": [], "ok": page(("1.0.0", True))}
urllib.request.urlopen = lambda url, timeout: io.BytesIO(json.dumps(A[url.split("/")[-2]]).encode())
script, ids = sys.argv[1], sys.argv[2:]
sys.argv = [script, *ids]
runpy.run_path(script, run_name="__main__")`;
  const latest = (...ids) => spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', stub, join(SCRIPTS, 'nuget-latest.py'), ...ids], { encoding: 'utf8' });
  let p = latest('pre', 'ok');
  assert.equal(p.status, 1, p.stderr);
  assert.match(p.stdout, /pre +no listed stable version \(last of 2 others: 0\.2\.0 unlisted\)/);
  assert.match(p.stdout, /ok +1\.0\.0/);
  p = latest('bad', 'list', 'ok');
  assert.equal(p.status, 2, p.stderr);
  assert.match(p.stdout, /bad +NOT READ/);
  assert.match(p.stdout, /list +NOT READ/);
});
