import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseStandards, validateSpec } from './check.js';
import { scenarioIds } from './scenarios.js';
import { listStandards } from './standards.js';
import { projectTree } from './tree.js';

/** Builds the planning prompt. Pure function, so it is easy to test. */
export function buildPrompt({ capability, spec, standards, scenarios = [], tree = '' }) {
  const standardsBlock = standards
    .map((s) => `<standard name="${s.name}">\n${s.text.trim()}\n</standard>`)
    .join('\n\n');
  const scenarioBlock = scenarios.map((s) => `- ${s.id}`).join('\n');
  const treeBlock = tree ? `\n<project-tree>\n${tree}\n</project-tree>\n` : '';

  return `You are planning the implementation of the capability "${capability}".

Write the plan to specline/specs/${capability}/plan.md. Do not write or change any code in this step.

## Rules

1. The standards below are mandatory. Every step of the plan must comply with them: coding conventions, architecture, data handling and testing. If a step would break a standard, change the step. If the spec cannot be met without breaking one, stop and list the conflict under "Deviations" in the plan for a human to decide. Never deviate silently.
2. The spec is the source of truth for behavior. Do not add behavior it does not describe, and do not drop any of it.
3. Read the existing code before planning. Reuse what exists, and ground each step in real files and names. Do not invent structure the project does not have. The project tree below is a starting point, not a substitute for reading the code.
4. Order the steps by dependency, each small enough for one pull request.
5. Tests come first: the first step writes one test per scenario before any implementation. Each test must cite its scenario id exactly as \`specline: <id>\` (in a display name, annotation or comment) so "specline verify-spec ${capability}" can find it. The scenario ids are listed below.

## plan.md format

- "# Plan: ${capability}"
- "## Steps": numbered, each naming the files it touches
- "## Scenario coverage": a table mapping every scenario id to the test that covers it
- "## Deviations": conflicts with the standards, or "None"

<standards>
${standardsBlock}
</standards>
${treeBlock}
<scenario-ids>
${scenarioBlock}
</scenario-ids>

<spec capability="${capability}">
${spec.trim()}
</spec>
`;
}

/** Prints the planning prompt to stdout. Returns a process exit code. */
export function generatePlan(capability, rootArg = '.') {
  if (!capability) {
    console.error('Usage: specline generate-plan <capability> [dir]');
    return 1;
  }

  const root = resolve(rootArg);
  const base = join(root, 'specline');
  const specFile = join(base, 'specs', capability, 'spec.md');
  if (!existsSync(specFile)) {
    console.error(`No spec found at specline/specs/${capability}/spec.md`);
    return 1;
  }

  const spec = readFileSync(specFile, 'utf8');
  const errors = validateSpec(spec).filter((i) => i.level === 'error');
  if (errors.length > 0) {
    console.error(`Fix the spec before planning (run "specline check"):`);
    for (const e of errors) console.error(`  ERROR  ${e.message}`);
    return 1;
  }

  const dir = join(base, 'standards');
  const available = listStandards(dir);

  // A spec may declare which standards apply ("Standards: backend/coding, backend/database").
  // Without the line, every standard is included.
  const declared = parseStandards(spec);
  let standards = available;
  if (declared) {
    if (declared.length === 0) {
      console.error('The "Standards:" line in the spec is empty.');
      return 1;
    }
    const unknown = declared.filter((n) => !available.some((s) => s.name === n));
    if (unknown.length > 0) {
      console.error(`Unknown standard(s): ${unknown.join(', ')} (see specline/standards/)`);
      return 1;
    }
    standards = declared.map((n) => available.find((s) => s.name === n));
  }
  if (standards.length === 0) {
    console.error('Error: no standards found in specline/standards/. A plan must follow them, so add at least one .md file.');
    return 1;
  }

  console.error(`Including standards: ${standards.map((s) => s.name).join(', ')}`);
  process.stdout.write(
    buildPrompt({
      capability,
      spec,
      standards,
      scenarios: scenarioIds(spec, capability),
      tree: projectTree(root),
    }),
  );
  return 0;
}
