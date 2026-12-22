import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PLACEHOLDER_RULES, SECRET_RULES, findForbidden } from './forbidden';

type Target = { dir: string; rules: 'secrets' | 'all' };

const listFiles = async (dir: string): Promise<string[]> => {
  const names = await readdir(dir);
  const nested = await Promise.all(
    names.map(async (name) => {
      const path = join(dir, name);
      return (await stat(path)).isDirectory() ? listFiles(path) : [path];
    }),
  );
  return nested.flat();
};

const listBuildFiles = async (dir: string): Promise<string[]> => {
  const files = await listFiles(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT' && error.path === dir) return [];
    throw error;
  });
  if (files.length === 0) throw new Error(`No build output in ${dir}`);
  return files;
};

export const scanBuild = async (targets: readonly Target[]): Promise<{ file: string; rule: string }[]> => {
  const found: { file: string; rule: string }[] = [];
  for (const { dir, rules } of targets) {
    const files = await listBuildFiles(dir);
    const all = [...SECRET_RULES, ...PLACEHOLDER_RULES];
    for (const file of files) {
      const data = await readFile(file);
      if (data.subarray(0, 8192).includes(0)) continue;
      // Source maps hold third-party sources that visitors never see rendered, so only secrets count there.
      const set = rules === 'all' && !file.endsWith('.map') ? all : SECRET_RULES;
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

export const runCli = (root: string): Promise<number> =>
  main(root).catch((error: Error) => {
    console.error(error.message);
    return 1;
  });

if (require.main === module) {
  runCli(resolve(__dirname, '../../..')).then((code) => process.exit(code));
}
