import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { isStale, parsePortfolioFile, validatePortfolioFrontmatter } from './portfolio';

const fixture = (name: string) => readFileSync(resolve(__dirname, '__fixtures__', name), 'utf8');

/** The minimal fixture with its frontmatter changed by `change`. */
function withFrontmatter(change: (frontmatter: Record<string, unknown>) => void): string {
  const [, yaml, body] = fixture('minimal.portfolio.md').split(/^---$/m);
  const frontmatter = parse(yaml) as Record<string, unknown>;
  change(frontmatter);
  return `---\n${stringify(frontmatter)}---${body}`;
}
const withKey = (key: string, value: unknown) => withFrontmatter(frontmatter => (frontmatter[key] = value));
const withoutKey = (key: string) => withFrontmatter(frontmatter => delete frontmatter[key]);

describe('parsePortfolioFile', () => {
  it('parses a valid file into frontmatter and body', () => {
    const result = parsePortfolioFile(fixture('valid.portfolio.md'));
    expect(result).toMatchObject({
      ok: true,
      value: { frontmatter: { title: 'Journal', kind: 'oss', stack: ['TypeScript', 'React'], lastReviewed: '2026-11-30' } },
    });
    expect(result.ok && result.value.body.trimStart()).toMatch(/^## Problem/);
  });

  it.each(['oss', 'work', 'library', 'tool', 'mobile', 'web'])('accepts kind %s', kind => {
    expect(parsePortfolioFile(withKey('kind', kind)).ok).toBe(true);
  });

  it('accepts a file with only the required fields', () => {
    expect(parsePortfolioFile(fixture('minimal.portfolio.md')).ok).toBe(true);
  });

  it('accepts CRLF line endings and a BOM', () => {
    expect(parsePortfolioFile('\uFEFF' + fixture('minimal.portfolio.md').replace(/\n/g, '\r\n')).ok).toBe(true);
  });

  it('ends the frontmatter only at a --- on its own line', () => {
    const result = parsePortfolioFile(withKey('tagline', 'Built with care ---'));
    expect(result).toMatchObject({ ok: true, value: { frontmatter: { tagline: 'Built with care ---' } } });
  });

  it.each([
    ['no frontmatter', '# Title only', /frontmatter/],
    ['no closing ---', '---\ntitle: x\n', /frontmatter/],
    ['frontmatter that is not a mapping', '---\n- a\n---\n', /\/ must be object/],
    ['frontmatter that is not YAML', '---\ntitle: [\n---\n', /YAML/],
    ['a missing required field', withoutKey('lastReviewed'), /must have required property 'lastReviewed'/],
    ['an unknown kind', withKey('kind', 'website'), /\/kind must be equal to one of the allowed values/],
    ['an unknown key', withKey('lastreviewed', '2026-01-01'), /must NOT have additional properties.*lastreviewed/],
    ['a date in another format', withKey('lastReviewed', '30/11/2026'), /\/lastReviewed must match format "date"/],
    ['a cover outside the repo', withKey('cover', '../x.png'), /\/cover must match pattern/],
    ['an absolute cover path', withKey('cover', '/x.png'), /\/cover must match pattern/],
    ['a non-https live link', withKey('links', { live: 'http://x.dev' }), /\/links\/live must match pattern/],
    ['an empty stack', withKey('stack', []), /\/stack must NOT have fewer than 1 items/],
  ])('rejects %s', (_, text, error) => {
    const result = parsePortfolioFile(text);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.join('\n')).toMatch(error);
  });
});

describe('validatePortfolioFrontmatter', () => {
  it('validates data that did not come from a file', () => {
    expect(validatePortfolioFrontmatter({ title: 'x' }).ok).toBe(false);
  });
});

describe('isStale', () => {
  it.each([
    ['2026-06-08', '2026-12-08', false], // exactly 6 months: not yet stale
    ['2026-06-07', '2026-12-08', true],
    ['2026-08-31', '2027-02-28', false], // the month end clamps
    ['2026-08-31', '2027-03-01', true],
    ['2027-01-01', '2026-12-08', false], // a future date is not stale
  ])('isStale(%s) on %s is %s', (lastReviewed, today, stale) => {
    expect(isStale(lastReviewed, new Date(`${today}T12:00:00Z`))).toBe(stale);
  });
});
