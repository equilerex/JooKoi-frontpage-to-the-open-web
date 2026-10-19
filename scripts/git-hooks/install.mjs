// `prepare` script: writes the git pre-commit hook so a fresh clone gets it on `pnpm install`.
//
// Writes into the repo's hooks dir (not core.hooksPath) so hooks owned by other tools,
// such as graphify's post-commit, keep working.

import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const out = spawnSync('git rev-parse --git-path hooks', { encoding: 'utf8', shell: true });
if (out.status !== 0) process.exit(0); // not a git checkout (CI tarball, etc.)

const hooksDir = resolve(out.stdout.trim());
mkdirSync(hooksDir, { recursive: true });

const hookPath = resolve(hooksDir, 'pre-commit');
writeFileSync(
  hookPath,
  '#!/bin/sh\n# Installed by scripts/git-hooks/install.mjs\nexec node scripts/git-hooks/pre-commit.mjs\n',
);
chmodSync(hookPath, 0o755);
