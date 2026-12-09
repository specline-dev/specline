import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadProject } from './project.js';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const titleCase = (capability) =>
  capability
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

/** Builds a starter spec. Every placeholder is marked TODO so `check` can warn about it. */
export function buildSpecTemplate(capability) {
  return `# ${titleCase(capability)}

## Purpose

TODO: one or two sentences on what this capability is for.

## Requirements

### Requirement: TODO name the first behavior
The system SHALL TODO state one specific, observable behavior.

#### Scenario: TODO name the main case
- **WHEN** TODO the trigger
- **THEN** TODO the observable outcome
`;
}

/**
 * Creates <specs>/<capability>/spec.md, in this repo or in the specs repo it points to.
 * Returns a process exit code.
 */
export function newCapability(capability, rootArg = '.') {
  if (!capability) {
    console.error('Usage: specline new <capability> [dir]');
    return 1;
  }
  if (!KEBAB.test(capability)) {
    console.error(`"${capability}" is not a valid capability name. Use kebab-case, e.g. password-reset.`);
    return 1;
  }

  const project = loadProject(rootArg);
  if (project.error) {
    console.error(project.error);
    return 1;
  }
  if (!existsSync(project.base)) {
    console.error(`No specline/ folder in ${project.root}. Run "specline init" first.`);
    return 1;
  }
  if (project.usesSpecsRepo && !existsSync(project.specsDir)) {
    console.error(`specs folder not found: ${project.specsDir} (check "specs" in specline/config.json)`);
    return 1;
  }

  const dir = join(project.specsDir, capability);
  if (existsSync(dir)) {
    console.error(`${dir} already exists.`);
    return 1;
  }

  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'spec.md');
  writeFileSync(file, buildSpecTemplate(capability));

  console.log(`Created ${file}`);
  console.log('Next: replace every TODO in the spec, then run "specline check".');
  return 0;
}
