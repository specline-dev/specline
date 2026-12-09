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
  specline plan <capability> [dir] [--side S] [--standards a,b] [--force]
                          Write the planning prompt (standards, project tree, spec, test status) to plan.md
                          for your agent (alias: generate-plan)
  specline verify <capability> [dir]
                          Check that every spec scenario is cited by a test (alias: verify-spec)
  specline <command> --help
                          Show a command's usage
  specline --help         Show this help
  specline --version      Show version

[dir] is the project root. Defaults to the current directory.
`;

function version() {
  const pkg = new URL('../package.json', import.meta.url);
  return JSON.parse(readFileSync(pkg, 'utf8')).version;
}

const COMMANDS = {
  init: { values: ['setup', 'specs'], bools: ['no-skills'], usage: 'init [dir] [--setup S] [--specs PATH] [--no-skills]' },
  new: { usage: 'new <capability> [dir]' },
  check: { usage: 'check [dir]' },
  plan: { values: ['side', 'standards'], bools: ['force'], usage: 'plan <capability> [dir] [--side S] [--standards a,b] [--force]' },
  verify: { usage: 'verify <capability> [dir]' },
};
const ALIASES = { 'generate-plan': 'plan', 'verify-spec': 'verify' };

/**
 * Splits args into value flags (--name value | --name=value), boolean flags (--name)
 * and positional arguments. Returns { error } for an unknown flag or a missing value.
 */
function parseArgs(args, { values = [], bools = [] }) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('--')) {
      rest.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    const name = eq > 0 ? arg.slice(2, eq) : arg.slice(2);
    if (values.includes(name)) {
      const value = eq > 0 ? arg.slice(eq + 1) : args[++i];
      if (value === undefined || value.startsWith('--')) return { error: `--${name} needs a value.` };
      flags[name] = value;
    } else if (bools.includes(name) && eq < 0) flags[name] = true;
    else return { error: `Unknown option: ${arg}` };
  }
  return { flags, rest };
}

const [rawCommand, ...args] = process.argv.slice(2);
const command = ALIASES[rawCommand] ?? rawCommand;

if (command === undefined || command === '--help' || command === '-h') {
  console.log(HELP);
} else if (command === '--version' || command === '-v') {
  console.log(version());
} else if (!COMMANDS[command]) {
  console.error(`Unknown command: ${rawCommand}
`);
  console.error(HELP);
  process.exitCode = 1;
} else if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: specline ${COMMANDS[command].usage}`);
} else {
  const parsed = parseArgs(args, COMMANDS[command]);
  if (parsed.error) {
    console.error(`${parsed.error}
Usage: specline ${COMMANDS[command].usage}`);
    process.exitCode = 1;
  } else {
    const { flags, rest } = parsed;
    switch (command) {
      case 'init':
        process.exitCode = init(rest[0] ?? '.', flags.setup ?? 'monorepo', {
          specs: flags.specs,
          skills: !flags['no-skills'],
        });
        break;
      case 'new':
        process.exitCode = newCapability(rest[0], rest[1] ?? '.');
        break;
      case 'check':
        process.exitCode = check(rest[0] ?? '.');
        break;
      case 'plan':
        process.exitCode = generatePlan(rest[0], rest[1] ?? '.', {
          side: flags.side,
          force: flags.force,
          standards: flags.standards?.split(',').map((s) => s.trim()).filter(Boolean),
        });
        break;
      case 'verify':
        process.exitCode = verifySpec(rest[0], rest[1] ?? '.');
        break;
    }
  }
}
