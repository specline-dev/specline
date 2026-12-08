import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { validateSpec } from './check.js';
import { loadProject } from './project.js';
import { scenarioIds } from './scenarios.js';
import { SIDES, listStandards, selectStandards, sidesPresent } from './standards.js';
import { projectTree } from './tree.js';

/** Builds the planning prompt. Pure function, so it is easy to test. */
export function buildPrompt({
  capability,
  spec,
  standards,
  scenarios = [],
  tree = '',
  side = null,
  planPath = `specline/specs/${capability}/plan.md`,
}) {
  const standardsBlock = standards
    .map((s) => `<standard name="${s.name}">\n${s.text.trim()}\n</standard>`)
    .join('\n\n');
  const scenarioBlock = scenarios.map((s) => `- ${s.id}`).join('\n');
  const treeBlock = tree ? `\n<project-tree>\n${tree}\n</project-tree>\n` : '';
  const repoPart = side ? `this repository (the ${side} side)` : 'this repository';

  return `You are planning the implementation of the capability "${capability}" in ${repoPart}.

Write the plan to ${planPath} (create the folders if needed). Do not write or change any code in this step.

## Rules

1. The standards below are mandatory. Every step of the plan must comply with them: coding conventions, architecture, data handling and testing. If a step would break a standard, change the step. If the spec cannot be met without breaking one, stop and list the conflict under "Deviations" in the plan for a human to decide. Never deviate silently.
2. The spec is the source of truth for behavior. It describes the whole product and does not say which repository implements what. Plan only the part that belongs in ${repoPart}, decided from the spec, the standards and the existing code. Do not add behavior the spec does not describe, and do not drop any that belongs here.
3. Read the existing code before planning. Reuse what exists, and ground each step in real files and names. Do not invent structure the project does not have. The project tree below is a starting point, not a substitute for reading the code.
4. Order the steps by dependency, each small enough for one pull request.
5. Tests come first: the first step writes one test per scenario that ${repoPart} implements, before any implementation. Each test must cite its scenario id exactly as \`specline: <id>\` (in a display name, annotation or comment) so "specline verify-spec ${capability}" can find it. The scenario ids are listed below.

## plan.md format

- "# Plan: ${capability}"
- "## Steps": numbered, each naming the files it touches
- "## Scenario coverage": a table mapping each scenario id this repository implements to the test that covers it
- "## Not in this repo": the scenario ids this repository does not implement, one per line, or "None". verify-spec treats these as not applicable here.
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

/**
 * Prints the planning prompt to stdout. Returns a process exit code.
 * options.side overrides the repo's side; options.standards narrows the standards.
 */
export function generatePlan(capability, rootArg = '.', options = {}) {
  if (!capability) {
    console.error('Usage: specline generate-plan <capability> [dir] [--side backend|frontend] [--standards a,b]');
    return 1;
  }

  const project = loadProject(rootArg);
  if (project.error) {
    console.error(project.error);
    return 1;
  }
  const { root, specsDir, plansDir, standardsDir, isSpecsRepo } = project;
  if (isSpecsRepo) {
    console.error('This is a specs-only repo. Run generate-plan from a code repo that points at it.');
    return 1;
  }

  const specFile = join(specsDir, capability, 'spec.md');
  if (!existsSync(specFile)) {
    console.error(`No spec found at ${specFile}`);
    return 1;
  }

  const spec = readFileSync(specFile, 'utf8');
  const errors = validateSpec(spec).filter((i) => i.level === 'error');
  if (errors.length > 0) {
    console.error(`Fix the spec before planning (run "specline check"):`);
    for (const e of errors) console.error(`  ERROR  ${e.message}`);
    return 1;
  }

  const available = listStandards(standardsDir);
  const present = sidesPresent(available);
  const side = options.side ?? project.side ?? (present.length === 1 ? present[0] : null);
  if (side && !SIDES.includes(side)) {
    console.error(`Unknown side "${side}". Use one of: ${SIDES.join(', ')}.`);
    return 1;
  }
  if (!side && present.length > 1) {
    console.error('Both backend and frontend standards exist. Pass --side backend|frontend.');
    return 1;
  }

  const only = options.standards?.length ? options.standards : undefined;
  const { standards, unknown } = selectStandards(available, side, only);
  if (unknown.length > 0) {
    console.error(`Unknown standard(s): ${unknown.join(', ')} (see specline/standards/)`);
    return 1;
  }
  if (standards.length === 0) {
    console.error('Error: no standards found in specline/standards/. A plan must follow them, so add at least one .md file.');
    return 1;
  }

  // Relative when planning the current project; absolute when another repo's path was
  // passed, so an agent running elsewhere writes the plan into the right place.
  const planFile = join(plansDir, capability, 'plan.md');
  const planPath =
    root === resolve('.') ? `specline/specs/${capability}/plan.md` : planFile.replaceAll('\\', '/');

  console.error(`Side: ${side ?? 'none'}. Including standards: ${standards.map((s) => s.name).join(', ')}`);
  process.stdout.write(
    buildPrompt({
      capability,
      spec,
      standards,
      scenarios: scenarioIds(spec, capability),
      tree: projectTree(root),
      side,
      planPath,
    }),
  );
  return 0;
}
