import { readFileSync } from 'node:fs';
import { allocate, formatCsv, parsePlan, PlanError } from './planner.ts';

interface Options {
  file: string;
  window: number;
}

const USAGE = 'usage: budget <plan.ini> [--window 8192]';

function parseArgs(argv: string[]): Options | null {
  let file = '';
  let window = 8192;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      return null;
    }
    if (arg === '--window') {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new PlanError('--window needs a value');
      }
      window = Number(value);
      index += 1;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new PlanError(`unknown flag ${arg}`);
    }
    if (file !== '') {
      throw new PlanError(`unexpected argument ${arg}`);
    }
    file = arg;
  }

  if (file === '') {
    throw new PlanError('missing plan file');
  }
  if (!Number.isInteger(window) || window <= 0) {
    throw new PlanError('--window must be a positive integer');
  }
  return { file, window };
}

export function main(argv: string[]): number {
  try {
    const options = parseArgs(argv);
    if (options === null) {
      console.log(USAGE);
      return 0;
    }
    const text = readFileSync(options.file, 'utf8');
    const plan = allocate(parsePlan(text), options.window);
    process.stdout.write(formatCsv(plan) + String.fromCharCode(10));
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`budget: ${message}`);
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
