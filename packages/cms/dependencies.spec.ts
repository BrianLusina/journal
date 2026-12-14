import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// The blog's Vercel functions are CommonJS and load @brianlusina/cms/server with require(). An ES-only
// dependency then needs Node's require(esm), which some runtimes don't have, and a dependency that
// fails to load crashes every function that imports the server entry, every source's routes at once.
// So every runtime dependency must load with require(esm) turned off.
const { dependencies } = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
};

// Except those only the projects entry (@brianlusina/cms/projects) loads: the sites import it from an
// ES module, and the blog never does (both checked below). sanitize-html is ES-only from 2.17.6, through
// htmlparser2 12, and the releases since carry XSS fixes this renderer needs. @brianlusina/media is
// TypeScript source, bundled into whatever imports it.
const PROJECTS_ONLY = ['@brianlusina/media', 'sanitize-html'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.') || entry.name === 'dist') return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|mts|cts|js|mjs|astro)$/.test(entry.name) && !/\.spec\./.test(entry.name) ? [path] : [];
  });
}

// A value import (or re-export) of `name`, static, side-effect or dynamic; `import type` is erased and
// loads nothing.
const imports = (source: string, name: string) =>
  new RegExp(`^\\s*(?:import|export)\\s+(?!type\\b)[^;]*?from\\s+['"]${name}['"]`, 'm').test(source) ||
  new RegExp(`^\\s*import\\s+['"]${name}['"]`, 'm').test(source) ||
  new RegExp(`(?:require|import)\\(\\s*['"]${name}['"]\\s*\\)`).test(source);

describe('runtime dependencies', () => {
  it.each(Object.keys(dependencies).filter(name => !PROJECTS_ONLY.includes(name)))(
    '%s loads as CommonJS, without require(esm)',
    name => {
      expect(() =>
        execFileSync(process.execPath, ['--no-experimental-require-module', '-e', `require(${JSON.stringify(name)})`], {
          cwd: __dirname,
          stdio: 'pipe',
        }),
      ).not.toThrow();
    },
  );

  it.each(PROJECTS_ONLY)('%s is imported only under src/projects', name => {
    const outside = sourceFiles(__dirname)
      .filter(file => !relative(__dirname, file).startsWith('src/projects/') && relative(__dirname, file) !== 'projects.ts')
      .filter(file => imports(readFileSync(file, 'utf8'), name));
    expect(outside).toEqual([]);
  });

  it('the blog never imports the projects entry', () => {
    const blog = resolve(__dirname, '../../apps/blog');
    const importers = sourceFiles(blog).filter(file => imports(readFileSync(file, 'utf8'), '@brianlusina/cms/projects'));
    expect(importers).toEqual([]);
  });
});
