// Releases, in two steps. See RELEASE_PROCESS.md.
//   npm run release:prepare 0.5.3                    (on a branch)
//   npm run release:prepare 0.6.0 "Release name"
//   node scripts/release.mjs publish                 (run by CI on main)
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const CONFIG = 'docs-site/docusaurus.config.ts';
// The version on display in the docs is the product version.
const CURRENT = /current: \{\s*label: '(\d+\.\d+\.\d+) — ([^']+)',\s*path: '\/',\s*\},/;

const config = readFileSync(CONFIG, 'utf8');
const [, current, currentName] = config.match(CURRENT) ?? refuse(`no current version found in ${CONFIG}`);

function refuse(reason) {
  console.error(`Refused: ${reason}`);
  process.exit(1);
}

function entry(key, version, name, path, banner = '') {
  return `${key}: {
              label: '${version} — ${name}',
              path: '${path}',${banner}
            },`;
}

function prepare(next = '', name = currentName, ...extra) {
  if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(next)) refuse(`"${next}" is not a version like 0.6.0`);
  if (next.localeCompare(current, 'en', { numeric: true }) <= 0) refuse(`${next} does not come after ${current}`);
  if (extra.length) refuse('put the name between double quotes');
  if (!name.trim()) refuse('the name is empty');
  if (/['\\\n]/.test(name)) refuse('the name cannot contain a quote, a backslash or a line break');

  let block = entry('current', next, name, '/');
  const minorOf = (version) => version.split('.').slice(0, 2).join('.');
  if (minorOf(next) !== minorOf(current)) {
    // Archive before writing the config: Docusaurus rejects a version it does not know yet.
    execFileSync('npx', ['docusaurus', 'docs:version', current], { cwd: 'docs-site', stdio: 'inherit' });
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
