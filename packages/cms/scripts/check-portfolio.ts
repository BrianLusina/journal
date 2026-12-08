// Checks a project repo's .portfolio.md for the reusable portfolio workflow
// (.github/workflows/portfolio.yml): bun packages/cms/scripts/check-portfolio.ts <file> [--today YYYY-MM-DD]
// Exits 1 with one GitHub annotation per problem, or 0 when the file passes.
import { existsSync, readFileSync } from 'node:fs';
import { checkPortfolio } from '../src/projects/check';

const [file, flag, value] = process.argv.slice(2);
if (!file || (flag !== undefined && (flag !== '--today' || !/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')))) {
  console.error('Usage: check-portfolio.ts <file> [--today YYYY-MM-DD]');
  process.exit(2);
}

const today = value ? new Date(`${value}T00:00:00Z`) : new Date();
const problems = checkPortfolio(existsSync(file) ? readFileSync(file, 'utf8') : null, today);
problems.forEach(problem => console.log(`::error file=${file}::${problem}`));
if (problems.length === 0) console.log(`${file} passes`);
process.exit(problems.length === 0 ? 0 : 1);
