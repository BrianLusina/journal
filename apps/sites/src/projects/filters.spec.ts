import type { UnifiedProject } from '@brianlusina/cms/projects';
import { applyFilters, filterHref, filterOptions, parseFilters } from './filters';

const project = (over: Partial<UnifiedProject> = {}): UnifiedProject =>
  ({
    id: 'github:journal',
    source: 'github',
    slug: 'journal',
    title: 'Journal',
    tagline: 'A monorepo',
    summary: '',
    kind: 'oss',
    status: 'live',
    stack: ['TypeScript'],
    year: 2024,
    lastReviewed: '2024-01-01',
    updatedAt: '2024-01-01T00:00:00Z',
    links: {},
    ...over,
  } as UnifiedProject);

const projects = [
  project({ slug: 'a', kind: 'work', status: 'archived', stack: ['Go', 'C#'] }),
  project({ slug: 'b', kind: 'oss', status: 'live', stack: ['go', 'TypeScript'] }),
  project({ slug: 'c', kind: 'oss', status: 'wip', stack: ['Rust'] }),
];
const options = filterOptions(projects);
const parse = (query: string) => parseFilters(new URLSearchParams(query), options);

describe('filterOptions', () => {
  it('lists the kinds and statuses present, in label order', () => {
    expect(options.kinds).toEqual(['oss', 'work']);
    expect(options.statuses).toEqual(['live', 'archived', 'wip']);
  });

  it('de-duplicates stacks case-insensitively and sorts them', () => {
    expect(options.stacks).toEqual(['C#', 'Go', 'Rust', 'TypeScript']);
  });

  it('keeps the first spelling', () => {
    const opts = filterOptions([project({ stack: ['Go', 'go', 'TypeScript'] })]);

    expect(opts.stacks).toEqual(['Go', 'TypeScript']);
  });
});

describe('parseFilters', () => {
  it('matches values case-insensitively and returns the option spelling', () => {
    expect(parse('kind=oss&stack=go&status=LIVE')).toEqual({
      kind: 'oss',
      stack: 'Go',
      status: 'live',
    });
  });

  it('ignores unknown and empty values', () => {
    expect(parse('kind=bogus&stack=')).toEqual({});
  });

  it('uses the first value of a repeated parameter', () => {
    expect(parse('kind=oss&kind=work')).toEqual({ kind: 'oss' });
  });

  it('ignores a stack that is not among the options', () => {
    expect(parse('stack=Haskell')).toEqual({});
  });
});

describe('applyFilters', () => {
  it('keeps every project for no filters', () => {
    expect(applyFilters(projects, {})).toEqual(projects);
  });

  it('combines the dimensions with AND', () => {
    const result = applyFilters(projects, { kind: 'oss', stack: 'Go' });

    expect(result.map((p) => p.slug)).toEqual(['b']);
  });

  it('filters by status', () => {
    expect(applyFilters(projects, { status: 'wip' }).map((p) => p.slug)).toEqual(['c']);
  });
});

describe('filterHref', () => {
  it('adds a filter, encoded', () => {
    expect(filterHref({ kind: 'oss' }, 'stack', 'C#')).toBe('/?kind=oss&stack=C%23');
  });

  it('removes a filter', () => {
    expect(filterHref({ kind: 'oss', stack: 'Go' }, 'kind', undefined)).toBe('/?stack=Go');
  });

  it('is `/` with no filters', () => {
    expect(filterHref({}, 'kind', undefined)).toBe('/');
  });

  it('writes parameters in kind, stack, status order', () => {
    expect(filterHref({ status: 'live', stack: 'Go' }, 'kind', 'oss')).toBe(
      '/?kind=oss&stack=Go&status=live',
    );
  });

  it('round-trips a stack with special characters', () => {
    const opts = filterOptions([project({ stack: ['C++'] })]);
    const url = new URL(filterHref({}, 'stack', 'C++'), 'https://x');

    expect(parseFilters(url.searchParams, opts).stack).toBe('C++');
  });
});
