// Git pre-commit: auto-fixes what CI would reject, blocks only on what it cannot fix.
//
// CI runs `format:check` and `lint` (src/**/*.ts, src/**/*.html). This mirrors both on the
// staged files: prettier --write, eslint --fix, re-stage, then fail if eslint still reports
// anything. Installed by scripts/git-hooks/install.mjs (the `prepare` script).
//
// Bypass in an emergency: `git commit --no-verify`.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const localBin = (name) =>
  `"${join(root, 'node_modules', '.bin', name + (process.platform === 'win32' ? '.cmd' : ''))}"`;

const run = (command) =>
  spawnSync(command, {
    cwd: root,
    shell: true,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

const staged = (run('git diff --cached --name-only --diff-filter=ACMR').stdout ?? '')
  .split('\n')
  .map((file) => file.trim())
  .filter((file) => file !== '' && existsSync(join(root, file)));

if (staged.length === 0) process.exit(0);

const quote = (files) => files.map((file) => `"${file}"`).join(' ');

const prettier = run(
  `${localBin('prettier')} --write --ignore-unknown --log-level=warn ${quote(staged)}`,
);
if (prettier.status !== 0) {
  process.stderr.write(`pre-commit: prettier failed.\n${prettier.stdout}${prettier.stderr}`);
  process.exit(1);
}

// Same scope as the `lint` target in angular.json.
const lintable = staged.filter((file) => /^src\/.*\.(?:ts|html)$/.test(file.replaceAll('\\', '/')));
const eslint =
  lintable.length > 0
    ? run(`${localBin('eslint')} --fix --no-warn-ignored ${quote(lintable)}`)
    : null;

// Re-stage whatever prettier and eslint rewrote.
run(`git add ${quote(staged)}`);

if (eslint && eslint.status !== 0) {
  process.stderr.write(
    `pre-commit: eslint errors that --fix cannot resolve. Commit blocked.\n${eslint.stdout}${eslint.stderr}`,
  );
  process.exit(1);
}
