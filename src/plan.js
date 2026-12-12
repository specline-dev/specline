import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { validateSpec } from './check.js';
import { PROMPT_MARKER, isPromptStub, loadProject } from './project.js';
import { scenarioIds } from './scenarios.js';
import { chooseStandards } from './standards.js';
import { projectTree } from './tree.js';
import { findCitations } from './verify.js';

/** Builds the planning prompt. Pure function, so it is easy to test. */
export function buildPrompt({
  capability,
  spec,
  standards,
  scenarios = [],
  tree = '',
  tested = new Map(),
  side = null,
  planPath = `specline/specs/${capability}/plan.md`,
}) {
  const standardsBlock = standards
    .map((s) => `<standard name="${s.name}">\n${s.text.trim()}\n</standard>`)
    .join('\n\n');
  const scenarioBlock = scenarios.map((s) => `- ${s.id}`).join('\n');
  const treeBlock = tree ? `\n<project-tree>\n${tree}\n</project-tree>\n` : '';
  const anyTested = scenarios.some((s) => tested.has(s.id));
  const statusLines = scenarios.map(
    (s) => `- ${s.id}: ${tested.has(s.id) ? `tested in ${tested.get(s.id).join(', ')}` : 'NO TEST YET'}`,
  );
  const statusBlock = anyTested ? `\n<test-status>\n${statusLines.join('\n')}\n</test-status>\n` : '';
  const repoPart = side ? `this repository (the ${side} side)` : 'this repository';

  return `You are planning the implementation of the capability "${capability}" in ${repoPart}.

Write the plan to ${planPath}. That file currently holds these instructions: replace all of its contents with the plan. Do not write or change any code in this step.

## Rules

1. The standards below are mandatory. Every step of the plan must comply with them: coding conventions, architecture, data handling and testing. If a step would break a standard, change the step. If the spec cannot be met without breaking one, stop and list the conflict under "Deviations" in the plan for a human to decide. Never deviate silently.
2. The spec is the source of truth for behavior. It describes the whole product and does not say which repository implements what. Plan only the part that belongs in ${repoPart}, decided from the spec, the standards and the existing code. Do not add behavior the spec does not describe, and do not drop any that belongs here.
3. Read the existing code before planning. Reuse what exists, and ground each step in real files and names. Do not invent structure the project does not have. The project tree below is a starting point, not a substitute for reading the code.
4. Order the steps by dependency, each small enough for one pull request.
5. Tests come first: the first step writes one test per scenario that ${repoPart} implements, before any implementation. Each test must cite its scenario id exactly as \`specline: <id>\` (in a display name, annotation or comment) so "specline verify ${capability}" can find it. The scenario ids are listed below. The last step runs this repository's full test suite (find the command in its build files) and fixes failures: the capability is done only when every test passes. specline does not run tests, so say in the plan which command to run.${
    anyTested
      ? `
6. Some scenarios already have tests here (see test-status). Do not re-plan work that exists: plan new tests and code only for scenarios marked NO TEST YET, and for tested ones read the cited test and add a step only if it no longer matches the spec's scenario. List the existing tests in the coverage table.`
      : ''
  }

## plan.md format

- "# Plan: ${capability}"
- "## Steps": numbered, each naming the files it touches
- "## Scenario tests": a table mapping each scenario id this repository implements to the test that covers it
- "## Not in this repo": the scenario ids this repository does not implement, one per line, or "None". verify treats these as not applicable here.
- "## Deviations": conflicts with the standards, or "None"

<standards>
${standardsBlock}
</standards>
${treeBlock}${statusBlock}
<scenario-ids>
${scenarioBlock}
</scenario-ids>

<spec capability="${capability}">
${spec.trim()}
</spec>
`;
}

/**
 * Writes the planning prompt to <plans>/<capability>/plan.md for the agent to replace
 * with the plan. Refuses to overwrite a plan that was already written unless
 * options.force. options.side overrides the repo's side; options.standards narrows the
 * standards. Returns a process exit code.
 */
export function generatePlan(capability, rootArg = '.', options = {}) {
  if (!capability) {
    console.error('Usage: specline plan <capability> [dir] [--side backend|frontend] [--standards a,b] [--force]');
    return 1;
  }

  const project = loadProject(rootArg);
  if (project.error) {
    console.error(project.error);
    return 1;
  }
  const { root, specsDir, plansDir, isSpecsRepo } = project;
  if (isSpecsRepo) {
    console.error('This is a specs-only repo. Run plan from a code repo that points at it.');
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

  const chosen = chooseStandards(project, options);
  if (chosen.error) {
    console.error(chosen.error);
    return 1;
  }
  const { side, standards } = chosen;

  // Relative when planning the current project; absolute when another repo's path was
  // passed, so an agent running elsewhere writes the plan into the right place.
  const planFile = join(plansDir, capability, 'plan.md');
  const planPath =
    root === resolve('.') ? `specline/specs/${capability}/plan.md` : planFile.replaceAll('\\', '/');

  if (existsSync(planFile) && !options.force && !isPromptStub(readFileSync(planFile, 'utf8'))) {
    console.error(`${planFile} already holds a plan. Pass --force to replace it with a fresh planning prompt.`);
    return 1;
  }

  const prompt =
    buildPrompt({
      capability,
      spec,
      standards,
      scenarios: scenarioIds(spec, capability),
      tree: projectTree(root),
      tested: findCitations(root),
      side,
      planPath,
    });
  mkdirSync(dirname(planFile), { recursive: true });
  writeFileSync(planFile, `${PROMPT_MARKER}

${prompt}`);

  console.log(`Side: ${side ?? 'all'}. Standards: ${standards.map((s) => s.name).join(', ')}`);
  console.log(`Wrote ${planPath}`);
  console.log('Next: ask your agent to follow the instructions in that file. It replaces the file with the plan.');
  return 0;
}
