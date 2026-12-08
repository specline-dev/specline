import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const IGNORED_DIRS = new Set([
  '.git', '.idea', '.vscode', '.claude', '.agents', '.gradle', '.mvn', '.next',
  'node_modules', 'target', 'build', 'dist', 'out', 'coverage', 'specline', 'openspec',
]);

/** A trimmed project file listing: limited depth and size, build output skipped. */
export function projectTree(root, { maxDepth = 4, maxEntries = 150 } = {}) {
  const lines = [];
  let truncated = false;

  const walk = (dir, depth) => {
    if (depth > maxDepth) return;
    const entries = readdirSync(dir)
      .filter((name) => !IGNORED_DIRS.has(name))
      .map((name) => ({ name, isDir: statSync(join(dir, name)).isDirectory() }))
      .sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (lines.length >= maxEntries) {
        truncated = true;
        return;
      }
      lines.push(`${'  '.repeat(depth)}${entry.name}${entry.isDir ? '/' : ''}`);
      if (entry.isDir) walk(join(dir, entry.name), depth + 1);
    }
  };

  walk(root, 0);
  if (truncated) lines.push('... (truncated)');
  return lines.join('\n');
}
