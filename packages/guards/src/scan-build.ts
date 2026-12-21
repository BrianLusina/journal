import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PLACEHOLDER_RULES, SECRET_RULES, findForbidden } from './forbidden';

type Target = { dir: string; rules: 'secrets' | 'all' };

const listFiles = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? listFiles(join(dir, e.name)) : [join(dir, e.name)])),
  );
  return nested.flat();
};

export const scanBuild = async (targets: readonly Target[]): Promise<{ file: string; rule: string }[]> => {
  const found: { file: string; rule: string }[] = [];
  for (const { dir, rules } of targets) {
    const files = await listFiles(dir);
    if (files.length === 0) throw new Error(`No build output in ${dir}`);
    const set = rules === 'all' ? [...SECRET_RULES, ...PLACEHOLDER_RULES] : SECRET_RULES;
    for (const file of files) {
      const data = await readFile(file);
      if (data.subarray(0, 8192).includes(0)) continue;
      for (const { rule } of findForbidden(data.toString('utf8'), set)) found.push({ file, rule });
    }
  }
  return found;
};

export const main = async (root: string): Promise<number> => {
  const found = await scanBuild([
    { dir: join(root, 'apps/blog/dist'), rules: 'all' },
    { dir: join(root, 'apps/sites/.vercel/output/static'), rules: 'all' },
    { dir: join(root, 'apps/sites/.vercel/output/functions'), rules: 'secrets' },
  ]);
  for (const { file, rule } of found) console.error(`${file}: ${rule}`);
  return found.length > 0 ? 1 : 0;
};

if (require.main === module) {
  main(resolve(__dirname, '../../..')).then(
    (code) => process.exit(code),
    (error: Error) => {
      console.error(error.message);
      process.exit(1);
    },
  );
}
