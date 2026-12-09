#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { init } from './init.js';
import { check } from './check.js';
import { newCapability } from './new.js';
import { generatePlan } from './plan.js';
import { verifySpec } from './verify.js';

const HELP = `specline - minimalist spec-driven development

Usage:
  specline init [dir] [--setup S] [--specs PATH] [--no-skills]
                          Scaffold specline/ for a setup and install the Claude Code skills:
                            monorepo (default)  backend + frontend + shared rules
                            specs               a specs-only repo (recommended for two repos)
                            backend | frontend  a code repo; --specs points it at the specs repo
  specline new <capability> [dir]
                          Create specs/<capability>/spec.md from a starter template
  specline check [dir]    Validate the specline/ folder structure and specs
  specline generate-plan <capability> [dir] [--side backend|frontend] [--standards a,b] [--force]
                          Write the planning prompt (standards, project tree, spec) to plan.md for an agent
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

/**
 * Splits args into value flags (--name value | --name=value), boolean flags (--name)
 * and positional arguments.
 */
function parseArgs(args, valueFlags, boolFlags = []) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const eq = arg.startsWith('--') ? arg.indexOf('=') : -1;
    const name = arg.startsWith('--') ? (eq > 0 ? arg.slice(2, eq) : arg.slice(2)) : null;
    if (name && valueFlags.includes(name)) flags[name] = eq > 0 ? arg.slice(eq + 1) : args[++i];
    else if (name && boolFlags.includes(name)) flags[name] = true;
    else rest.push(arg);
  }
  return { flags, rest };
}

const [command, ...args] = process.argv.slice(2);

switch (command) {
  case 'init': {
    const { flags, rest } = parseArgs(args, ['setup', 'specs'], ['no-skills']);
    process.exitCode = init(rest[0] ?? '.', flags.setup ?? 'monorepo', {
      specs: flags.specs,
      skills: !flags['no-skills'],
    });
    break;
  }
  case 'new': {
    process.exitCode = newCapability(args[0], args[1] ?? '.');
    break;
  }
  case 'check':
    process.exitCode = check(args[0] ?? '.');
    break;
  case 'generate-plan':
  case 'plan': {
    const { flags, rest } = parseArgs(args, ['side', 'standards'], ['force']);
    process.exitCode = generatePlan(rest[0], rest[1] ?? '.', {
      side: flags.side,
      force: flags.force,
      standards: flags.standards?.split(',').map((s) => s.trim()).filter(Boolean),
    });
    break;
  }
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
