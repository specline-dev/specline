#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { init } from './init.js';
import { check } from './check.js';
import { generatePlan } from './plan.js';
import { verifySpec } from './verify.js';

const HELP = `specline - minimalist spec-driven development

Usage:
  specline init [dir]     Scaffold specline/standards and specline/specs
  specline check [dir]    Validate the specline/ folder structure and specs
  specline generate-plan <capability> [dir]
                          Print a planning prompt (standards, project tree, spec) for an agent
                          (alias: plan)
  specline verify-spec <capability> [dir]
                          Check that every spec scenario is cited by a test
  specline --help         Show this help
  specline --version      Show version

[dir] is the project root. Defaults to the current directory.
`;

function version() {
  const pkg = new URL('../package.json', import.meta.url);
  return JSON.parse(readFileSync(pkg, 'utf8')).version;
}

const [command, ...args] = process.argv.slice(2);

switch (command) {
  case 'init':
    process.exitCode = init(args[0] ?? '.');
    break;
  case 'check':
    process.exitCode = check(args[0] ?? '.');
    break;
  case 'generate-plan':
  case 'plan':
    process.exitCode = generatePlan(args[0], args[1] ?? '.');
    break;
  case 'verify-spec':
    process.exitCode = verifySpec(args[0], args[1] ?? '.');
    break;
  case '--version':
  case '-v':
    console.log(version());
    break;
  case undefined:
  case '--help':
  case '-h':
    console.log(HELP);
    break;
  default:
    console.error(`Unknown command: ${command}\n`);
    console.error(HELP);
    process.exitCode = 1;
}
