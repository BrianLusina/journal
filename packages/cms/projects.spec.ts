import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Project code (markdown-it, sanitize-html, the GitHub client) belongs to @brianlusina/cms/projects.
// The blog loads index.ts and server.ts, so neither may load it; a type-only export is erased.
describe('the cms entries', () => {
  it.each(['index.ts', 'server.ts'])("the blog's %s never loads project code", entry => {
    const lines = readFileSync(resolve(__dirname, entry), 'utf8')
      .split('\n')
      .filter(line => line.includes('src/projects/') || /['"]\.\/projects['"]/.test(line));
    expect(lines.filter(line => !(entry === 'index.ts' && /^export type \{/.test(line)))).toEqual([]);
  });
});
