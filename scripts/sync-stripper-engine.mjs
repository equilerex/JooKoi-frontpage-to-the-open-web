// Copies the LLM cleanup engine from the standalone jookoi-llm-fluffy-stripper repo.
//
//   node scripts/sync-stripper-engine.mjs [path to that repo]   copy (default: the sibling folder)
//   node scripts/sync-stripper-engine.mjs --check               only verify the copy is unedited
//   --force                                                     overwrite a copy that was edited here
//
// One way only: engine changes are made in the standalone repo, where its tests are. The copy
// carries `synced-from.json` with the source commit and a hash, so a hand edit is found.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'src/app/app-shell/tools/stripper/engine');
const RECORD = 'synced-from.json';

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const force = args.includes('--force');
const source = resolve(
  args.find((arg) => !arg.startsWith('--')) ?? join(root, '../jookoi-llm-fluffy-stripper'),
);

function fail(message) {
  console.error(`sync-stripper-engine: ${message}`);
  process.exit(1);
}

/** Hash of all files. Line endings are ignored, git may convert them. */
function hashOf(folder) {
  const hash = createHash('sha256');
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== RECORD)
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ path, name: relative(folder, path).replaceAll('\\', '/') }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const { path, name } of files) {
    hash.update(`${name}\0${readFileSync(path, 'utf8').replaceAll('\r\n', '\n')}\0`);
  }
  return hash.digest('hex');
}

function gitInSource(...gitArgs) {
  const out = spawnSync('git', gitArgs, { cwd: source, encoding: 'utf8' });
  if (out.status !== 0) fail(`git ${gitArgs.join(' ')} failed in ${source}\n${out.stderr ?? ''}`);
  return out.stdout.trim();
}

const recordPath = join(target, RECORD);
const record = existsSync(recordPath) ? JSON.parse(readFileSync(recordPath, 'utf8')) : null;
const isUnedited = record !== null && record.hash === hashOf(target);

if (checkOnly) {
  if (!isUnedited) fail('the engine copy was edited here. Make the change in the standalone repo.');
  console.log(`sync-stripper-engine: unedited copy of ${record.commit.slice(0, 7)}.`);
  process.exit(0);
}

if (existsSync(target) && !isUnedited && !force) {
  fail('the engine copy was edited here. Move the change to the standalone repo, or use --force.');
}
const sourceEngine = join(source, 'src/engine');
if (!existsSync(sourceEngine)) fail(`no engine at ${sourceEngine}`);
if (gitInSource('status', '--porcelain', '--', 'src/engine')) {
  fail('the source engine has uncommitted changes. Commit them first.');
}

// Copy beside the target first, so a failed copy leaves the old engine in place.
const incoming = `${target}.incoming`;
rmSync(incoming, { recursive: true, force: true });
cpSync(sourceEngine, incoming, { recursive: true });
const commit = gitInSource('rev-parse', 'HEAD');
writeFileSync(
  join(incoming, RECORD),
  `${JSON.stringify({ repo: 'jookoi-llm-fluffy-stripper', commit, hash: hashOf(incoming) }, null, 2)}\n`,
);
rmSync(target, { recursive: true, force: true });
renameSync(incoming, target);
console.log(`sync-stripper-engine: copied ${commit.slice(0, 7)}.`);
