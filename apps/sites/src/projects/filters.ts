import type { PortfolioKind, PortfolioStatus, UnifiedProject } from '@brianlusina/cms/projects';
import { KIND_LABEL, STATUS_LABEL } from './labels';

export type FilterName = 'kind' | 'stack' | 'status';
export type ProjectFilters = { kind?: PortfolioKind; stack?: string; status?: PortfolioStatus };
export type FilterOptions = {
  kinds: PortfolioKind[];
  stacks: string[];
  statuses: PortfolioStatus[];
};

const FILTER_ORDER: FilterName[] = ['kind', 'stack', 'status'];

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The options present among `projects`: kinds and statuses in KIND_LABEL/STATUS_LABEL key order, stacks de-duplicated case-insensitively (first spelling kept) and sorted case-insensitively. */
export function filterOptions(projects: UnifiedProject[]): FilterOptions {
  const stacks: string[] = [];
  for (const tech of projects.flatMap((p) => p.stack)) {
    if (!stacks.some((s) => sameText(s, tech))) stacks.push(tech);
  }
  return {
    kinds: (Object.keys(KIND_LABEL) as PortfolioKind[]).filter((k) =>
      projects.some((p) => p.kind === k),
    ),
    stacks: stacks.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())),
    statuses: (Object.keys(STATUS_LABEL) as PortfolioStatus[]).filter((s) =>
      projects.some((p) => p.status === s),
    ),
  };
}

/** First value of each known parameter; values matched case-insensitively against `options` and returned in the option's spelling; anything else ignored. */
export function parseFilters(params: URLSearchParams, options: FilterOptions): ProjectFilters {
  const match = <T extends string>(name: FilterName, choices: T[]) => {
    const value = params.get(name);
    return value === null ? undefined : choices.find((c) => sameText(c, value));
  };
  const filters: ProjectFilters = {
    kind: match('kind', options.kinds),
    stack: match('stack', options.stacks),
    status: match('status', options.statuses),
  };
  return Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined));
}

/** Projects matching every set filter (stack case-insensitively), order kept. */
export function applyFilters(
  projects: UnifiedProject[],
  filters: ProjectFilters,
): UnifiedProject[] {
  const { kind, stack, status } = filters;
  return projects.filter(
    (p) =>
      (kind === undefined || p.kind === kind) &&
      (status === undefined || p.status === status) &&
      (stack === undefined || p.stack.some((s) => sameText(s, stack))),
  );
}

/** `/` plus the query for `filters` with `name` set to `value` (or removed when undefined); parameters in the order kind, stack, status. */
export function filterHref(
  filters: ProjectFilters,
  name: FilterName,
  value: string | undefined,
): string {
  const next: Partial<Record<FilterName, string>> = { ...filters, [name]: value };
  const params = new URLSearchParams();
  for (const key of FILTER_ORDER) {
    const v = next[key];
    if (v !== undefined) params.set(key, v);
  }
  const query = params.toString();
  return query ? `/?${query}` : '/';
}
