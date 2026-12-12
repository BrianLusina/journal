import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkPortfolio } from './check';

const read = (path: string) => readFileSync(resolve(__dirname, '../../../..', path), 'utf8');
const fixture = (name: string) => read(`packages/cms/src/projects/__fixtures__/${name}`);
const today = new Date('2026-12-08T12:00:00Z');

describe('checkPortfolio', () => {
  it('passes the template', () => {
    expect(checkPortfolio(read('docs/portfolio/template.portfolio.md'), new Date('2026-12-01T00:00:00Z'))).toEqual([]);
  });

  it('reports a missing file', () => {
    expect(checkPortfolio(null, today)).toEqual(['.portfolio.md not found at the repo root']);
  });

  it('reports schema problems', () => {
    expect(checkPortfolio(fixture('invalid.portfolio.md'), today).join('\n')).toMatch(/\/kind must be equal to one of the allowed values/);
  });

  it('reports a stale file', () => {
    expect(checkPortfolio(fixture('stale.portfolio.md'), today)).toEqual([
      'lastReviewed is 2026-05-01, more than 6 months ago: check the write-up is still true, then update lastReviewed',
    ]);
  });
});
