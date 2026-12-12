import { statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname } from 'node:path';

const git = (file, ...args) =>
  execFileSync('git', ['-C', dirname(file), ...args, '--', basename(file)], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();

/**
 * When a file last changed, in ms. A file git tracks and has not modified is dated by its last
 * commit, because a fresh clone gives every file the same modified time. Any other file (local
 * changes, untracked, not in a git repo, git missing) is dated by its modified time.
 */
export function lastChanged(file) {
  try {
    if (git(file, 'status', '--porcelain') === '') {
      const committed = git(file, 'log', '-1', '--format=%ct');
      if (committed) return Number(committed) * 1000;
    }
  } catch {
    // not a git repo, or git is not installed
  }
  return statSync(file).mtimeMs;
}
