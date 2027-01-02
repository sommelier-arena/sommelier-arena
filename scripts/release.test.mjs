// Runs the real release script on a throwaway copy of the docs site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SKIPPED = ['node_modules', 'build', '.docusaurus'];

/** Copy what the script reads and writes, and return the version on display. */
function copyRepo(t) {
  const dir = mkdtempSync(join(tmpdir(), 'release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));
  cpSync(join(ROOT, 'scripts'), join(dir, 'scripts'), { recursive: true });
  cpSync(join(ROOT, 'docs-site'), join(dir, 'docs-site'), {
    recursive: true,
    filter: (path) => !SKIPPED.includes(basename(path)),
  });
  const [, current, name] = config(dir).match(/current: \{\s*label: '(\S+) — (.+)'/);
  git(dir, 'init', '-q');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'release');
  git(dir, 'tag', current);
  symlinkSync(join(ROOT, 'docs-site/node_modules'), join(dir, 'docs-site/node_modules'));
  const [major, minor, patch] = current.split('.').map(Number);
  return { dir, current, name, nextPatch: `${major}.${minor}.${patch + 1}`, nextMinor: `${major}.${minor + 1}.0` };
}

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd });
const config = (dir) => readFileSync(join(dir, 'docs-site/docusaurus.config.ts'), 'utf8');
const archives = (dir) => JSON.parse(readFileSync(join(dir, 'docs-site/versions.json'), 'utf8'));
const prepare = (dir, ...args) =>
  spawnSync('npm', ['run', '--silent', 'release:prepare', '--', ...args], { cwd: dir, encoding: 'utf8' });

test('a patch version changes the number and archives nothing', (t) => {
  const { dir, current, name, nextPatch } = copyRepo(t);
  const before = { config: config(dir), archives: archives(dir) };

  const run = prepare(dir, nextPatch);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(config(dir), before.config.replace(`'${current} — ${name}'`, `'${nextPatch} — ${name}'`));
  assert.deepEqual(archives(dir), before.archives);
});

test('a minor version also archives the docs of the version it replaces', (t) => {
  const { dir, current, name, nextMinor } = copyRepo(t);
  const before = archives(dir);

  const run = prepare(dir, nextMinor, 'Cellar');

  assert.equal(run.status, 0, run.stderr);
  assert.ok(config(dir).includes(`label: '${nextMinor} — Cellar'`));
  assert.ok(config(dir).includes(`'${current}': {
              label: '${current} — ${name}',
              path: '/v${current}',
              banner: 'none',
            },`));
  assert.deepEqual(archives(dir), [current, ...before]);
  assert.ok(existsSync(join(dir, `docs-site/versioned_docs/version-${current}/intro.md`)));
});

test('the archive holds the docs as published, not those already written for the next version', (t) => {
  const { dir, current, nextMinor } = copyRepo(t);
  const docs = join(dir, 'docs-site/docs');
  const published = readFileSync(join(docs, 'intro.md'), 'utf8');
  writeFileSync(join(docs, 'intro.md'), `${published}\nComing in ${nextMinor}.\n`);
  writeFileSync(join(docs, 'new-page.md'), '# New page\n');
  const sidebars = join(dir, 'docs-site/sidebars.ts');
  writeFileSync(sidebars, readFileSync(sidebars, 'utf8').replace("'intro'", "'intro', 'new-page'"));
  git(dir, 'add', 'docs-site/docs', 'docs-site/sidebars.ts');
  git(dir, 'commit', '-q', '-m', 'next docs');
  // Left over by an abandoned preparation.
  const leftover = join(dir, `docs-site/versioned_docs/version-${current}/stale.md`);
  mkdirSync(join(leftover, '..'));
  writeFileSync(leftover, 'stale');

  const run = prepare(dir, nextMinor);

  assert.equal(run.status, 0, run.stderr);
  const archive = join(dir, `docs-site/versioned_docs/version-${current}`);
  assert.equal(readFileSync(join(archive, 'intro.md'), 'utf8'), published);
  assert.ok(!existsSync(join(archive, 'new-page.md')));
  assert.ok(!existsSync(leftover));
  const menu = readFileSync(join(dir, `docs-site/versioned_sidebars/version-${current}-sidebars.json`), 'utf8');
  assert.ok(!menu.includes('new-page'));
  assert.ok(existsSync(join(docs, 'new-page.md')), 'the docs being written stay in place');
});

test('a version is refused while the current one has no tag', (t) => {
  const { dir, current, nextPatch, nextMinor } = copyRepo(t);
  const before = config(dir);
  git(dir, 'tag', '-d', current);

  for (const next of [nextPatch, nextMinor]) {
    const run = prepare(dir, next);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /^Refused: .*git fetch --tags/m);
    assert.equal(config(dir), before);
  }
});

test('an existing archive is never overwritten', (t) => {
  const { dir, current, nextMinor } = copyRepo(t);
  writeFileSync(join(dir, 'docs-site/versions.json'), JSON.stringify([current, ...archives(dir)]));
  const before = config(dir);

  const run = prepare(dir, nextMinor);

  assert.equal(run.status, 1);
  assert.match(run.stderr, /^Refused: .*already archived/m);
  assert.equal(config(dir), before);
});

test('a wrong version or name is refused and nothing changes', (t) => {
  const { dir, current, nextPatch } = copyRepo(t);
  const before = config(dir);

  const wrongVersions = [[], ['next'], [`v${nextPatch}`], [current], ['0.4.9']];
  // The last one is a name typed without its quotes.
  const wrongNames = [[nextPatch, "Editor's choice"], [nextPatch, ' '], [nextPatch, 'Release', 'name']];
  for (const args of [...wrongVersions, ...wrongNames]) {
    const run = prepare(dir, ...args);
    assert.equal(run.status, 1, `"${args}" must be refused`);
    assert.match(run.stderr, /^Refused: /, `"${args}" must say why`);
    assert.equal(config(dir), before);
  }
});

/** Run the CI step against a real origin. Only GitHub's own command, gh, is replaced: it records its arguments. */
function publish({ dir }, origin) {
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nprintf '%s\\n' "$@" > "${dir}/gh-args"\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  git(dir, 'remote', 'add', 'origin', origin);
  const run = spawnSync('node', ['scripts/release.mjs', 'publish'], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_SHA: 'abc123' },
  });
  const args = join(dir, 'gh-args');
  return { ...run, gh: existsSync(args) ? readFileSync(args, 'utf8').trim().split('\n') : null };
}

function originWithTags(dir, ...tags) {
  const origin = join(dir, 'origin');
  mkdirSync(origin);
  git(origin, 'init', '-q');
  git(origin, 'commit', '-q', '--allow-empty', '-m', 'start');
  tags.forEach((tag) => git(origin, 'tag', tag));
  return origin;
}

test('publish creates the tag and the release of a version that has none', (t) => {
  const repo = copyRepo(t);
  // A longer tag that only looks like the current one must not count.
  const run = publish(repo, originWithTags(repo.dir, `${repo.current}0`));
  assert.equal(run.status, 0, run.stderr);
  const expected = ['release', 'create', repo.current, '--target', 'abc123', '--title', `v${repo.current}`, '--generate-notes'];
  assert.deepEqual(run.gh, expected);
});

test('publish does nothing when the version already has its tag', (t) => {
  const repo = copyRepo(t);
  const run = publish(repo, originWithTags(repo.dir, repo.current));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.gh, null);
});

test('publish stops when the tags cannot be read', (t) => {
  const repo = copyRepo(t);
  const run = publish(repo, join(repo.dir, 'missing'));
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^Refused: /);
  assert.equal(run.gh, null);
});
