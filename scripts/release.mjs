// Releases, in two steps. See RELEASE_PROCESS.md.
//   npm run release:prepare 0.5.3                    (on a branch)
//   npm run release:prepare 0.6.0 "Release name"
//   node scripts/release.mjs publish                 (run by CI on main)
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CONFIG = 'docs-site/docusaurus.config.ts';
const VERSIONS = 'docs-site/versions.json';
// The version on display in the docs is the product version.
const CURRENT = /current: \{\s*label: '(\d+\.\d+\.\d+) — ([^']+)',\s*path: '\/',\s*\},/;

process.on('uncaughtException', ({ message }) => {
  console.error(`Refused: ${message}`);
  process.exit(1);
});

function refuse(reason) {
  throw new Error(reason);
}

const config = readFileSync(CONFIG, 'utf8');
const [, current, currentName] = config.match(CURRENT) ?? refuse(`no current version found in ${CONFIG}`);

function entry(key, version, name, path, banner = '') {
  return `${key}: {
              label: '${version} — ${name}',
              path: '${path}',${banner}
            },`;
}

/** Archives the docs of the current version as they were published: main may already describe the next one. */
function archive() {
  const versions = JSON.parse(readFileSync(VERSIONS, 'utf8'));
  if (versions.includes(current)) refuse(`${current} is already archived`);
  const dir = mkdtempSync(join(tmpdir(), 'docs-'));
  try {
    const tar = join(dir, 'docs.tar');
    execFileSync('git', ['archive', '-o', tar, `refs/tags/${current}`, 'docs-site']);
    execFileSync('tar', ['-xf', tar, '-C', dir]);
    const published = join(dir, 'docs-site');
    symlinkSync(resolve('docs-site/node_modules'), join(published, 'node_modules'));
    execFileSync('npx', ['docusaurus', 'docs:version', current], { cwd: published, stdio: 'inherit' });
    for (const path of [`versioned_docs/version-${current}`, `versioned_sidebars/version-${current}-sidebars.json`]) {
      rmSync(join('docs-site', path), { recursive: true, force: true });
      cpSync(join(published, path), join('docs-site', path), { recursive: true });
    }
    writeFileSync(VERSIONS, `${JSON.stringify([current, ...versions], null, 2)}\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function prepare(next = '', name = currentName, ...extra) {
  if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(next)) refuse(`"${next}" is not a version like 0.6.0`);
  if (next.localeCompare(current, 'en', { numeric: true }) <= 0) refuse(`${next} does not come after ${current}`);
  if (extra.length) refuse('put the name between double quotes');
  if (!name.trim()) refuse('the name is empty');
  if (/['\\\n]/.test(name)) refuse('the name cannot contain a quote, a backslash or a line break');
  // A version prepared over an unpublished one would skip it for good.
  if (spawnSync('git', ['rev-parse', '--quiet', '--verify', `refs/tags/${current}`]).status !== 0)
    refuse(`${current} has no tag here. Run "git fetch --tags"; if it is still missing, ${current} is not published yet`);

  let block = entry('current', next, name, '/');
  const minorOf = (version) => version.split('.').slice(0, 2).join('.');
  if (minorOf(next) !== minorOf(current)) {
    archive();
    block += `\n            ${entry(`'${current}'`, current, currentName, `/v${current}`, "\n              banner: 'none',")}`;
  }
  writeFileSync(CONFIG, config.replace(CURRENT, () => block));
  console.log(`${current} → ${next}. Commit, open a PR and merge it: CI publishes the release.`);
}

function publish() {
  // ls-remote exits with 0 when the tag exists, 2 when it does not, anything else is a failure.
  const { status } = spawnSync('git', ['ls-remote', '--exit-code', '--tags', 'origin', `refs/tags/${current}`]);
  if (status === 0) return console.log(`${current} is already published: nothing to do.`);
  if (status !== 2) refuse('the tags of the repository cannot be read');
  const target = process.env.GITHUB_SHA ?? refuse('GITHUB_SHA is missing: publish runs in CI');
  // Creates the tag and the GitHub Release together.
  execFileSync(
    'gh',
    ['release', 'create', current, '--target', target, '--title', `v${current}`, '--generate-notes'],
    { stdio: 'inherit' },
  );
}

const [command, ...args] = process.argv.slice(2);
if (command === 'prepare') prepare(...args);
else if (command === 'publish') publish();
else refuse('use "prepare" or "publish"');
