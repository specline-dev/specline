import { statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, join } from 'node:path';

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

// Starting git is slow, so the functions below ask about many files at once.
const FILES_PER_CALL = 100; // keeps the command line within the Windows limit

/** Runs git in root on the files, some at a time, and returns all output lines. Throws if git fails. */
function gitLines(root, args, files) {
  const lines = [];
  for (let i = 0; i < files.length; i += FILES_PER_CALL) {
    const out = execFileSync('git', ['-C', root, '-c', 'core.quotepath=false', ...args, '--', ...files.slice(i, i + FILES_PER_CALL)], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 256 * 1024 * 1024,
    });
    lines.push(...out.split('\n').filter(Boolean));
  }
  return lines;
}

/** Map<file, its commits, newest first: [{ hash, time (ms) }]>. Paths are relative to root, with "/". */
function commitsOf(root, files) {
  const commits = new Map();
  let commit = null;
  for (const line of gitLines(root, ['log', '--format=commit:%H %ct', '--name-only', '--relative'], files)) {
    const m = /^commit:(\w+) (\d+)$/.exec(line);
    if (m) commit = { hash: m[1], time: Number(m[2]) * 1000 };
    else commits.set(line, [...(commits.get(line) ?? []), commit]);
  }
  return commits;
}

/** Like lastChanged, for many files of one repo: Map<file, ms>. Paths are relative to root, with "/". */
export function lastChangedAll(root, files) {
  let commits = new Map();
  let edited = new Set();
  try {
    edited = new Set(gitLines(root, ['diff', '--name-only', '--relative', 'HEAD'], files));
    commits = commitsOf(root, files);
  } catch {
    // not a git repo, no commits yet, or git is not installed
  }
  return new Map(files.map((file) => {
    const committed = edited.has(file) ? undefined : commits.get(file)?.[0].time;
    return [file, committed ?? statSync(join(root, file)).mtimeMs];
  }));
}

/** Every committed version of each file, newest first: Map<file, [{ time (ms), text }]>. Empty without git history. */
export function committedVersions(root, files) {
  const versions = new Map();
  try {
    const wanted = [...commitsOf(root, files)].flatMap(([file, commits]) => commits.map((c) => ({ file, ...c })));
    if (wanted.length === 0) return versions;
    // Each version is answered as "<hash> blob <size>\n<content>\n", or "<name> missing\n".
    const out = execFileSync('git', ['-C', root, 'cat-file', '--batch'], {
      input: wanted.map(({ hash, file }) => `${hash}:./${file}\n`).join(''),
      stdio: ['pipe', 'pipe', 'ignore'],
      maxBuffer: 256 * 1024 * 1024,
    });
    let at = 0;
    for (const { file, time } of wanted) {
      const end = out.indexOf('\n', at);
      const size = / blob (\d+)$/.exec(out.toString('utf8', at, end))?.[1];
      at = end + 1;
      if (size === undefined) continue; // the file was deleted in this commit
      versions.set(file, [...(versions.get(file) ?? []), { time, text: out.toString('utf8', at, at + Number(size)) }]);
      at += Number(size) + 1;
    }
  } catch {
    return new Map();
  }
  return versions;
}
