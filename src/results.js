import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CITATION } from './citations.js';

const XML_ENTITIES = { '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&' };
const decode = (s) => s.replace(/&(?:quot|apos|lt|gt|amp);/g, (e) => XML_ENTITIES[e]);

const xmlFiles = (path) => {
  if (statSync(path).isFile()) return [path];
  const files = [];
  for (const name of readdirSync(path)) {
    const full = join(path, name);
    if (statSync(full).isDirectory()) files.push(...xmlFiles(full));
    else if (name.endsWith('.xml')) files.push(full);
  }
  return files;
};

/**
 * Reads JUnit XML test reports (a file, or a folder searched for .xml files) and returns
 * Map<scenario id, 'passed' | 'failed' | 'skipped'> for every test whose name or class contains "spec: <id>".
 * A scenario with several tests is failed if any failed, else passed if any passed. Returns { error } if no
 * test cases are found.
 */
export function readResults(path) {
  if (!existsSync(path)) return { error: `Test results not found: ${path}. Run your tests first, or point --results at the report folder.` };
  const rank = { skipped: 0, passed: 1, failed: 2 };
  const results = new Map();
  let cases = 0;
  // Attribute values are matched whole, because an unescaped ">" is legal inside them.
  const testcase = /<testcase\b((?:"[^"]*"|'[^']*'|[^>"'])*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  for (const file of xmlFiles(path)) {
    const xml = readFileSync(file, 'utf8');
    for (const m of xml.matchAll(testcase)) {
      cases++;
      const body = m[2] ?? '';
      const status = /<(failure|error)\b/.test(body) ? 'failed' : /<skipped\b/.test(body) ? 'skipped' : 'passed';
      for (const id of new Set([...decode(m[1]).matchAll(CITATION)].map((c) => c[1]))) {
        if (!results.has(id) || rank[status] > rank[results.get(id)]) results.set(id, status);
      }
    }
  }
  if (cases === 0) return { error: `No test cases found in ${path}: --results expects JUnit XML reports.` };
  return { results };
}
