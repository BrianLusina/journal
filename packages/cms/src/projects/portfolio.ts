import Ajv2020, { type ErrorObject } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';
import schema from './portfolio.schema.json';

export type PortfolioKind = 'oss' | 'work' | 'library' | 'tool' | 'mobile' | 'web';
export type PortfolioStatus = 'live' | 'maintained' | 'archived' | 'wip';

/** The frontmatter of a `.portfolio.md`, as `portfolio.schema.json` describes it. */
export type PortfolioFrontmatter = {
  title: string;
  tagline: string;
  summary: string;
  kind: PortfolioKind;
  status: PortfolioStatus;
  stack: string[];
  year: number;
  /** YYYY-MM-DD */
  lastReviewed: string;
  featured?: boolean;
  order?: number;
  links?: { live?: string; docs?: string };
  cover?: string;
  draft?: boolean;
};

export type PortfolioFile = { frontmatter: PortfolioFrontmatter; body: string };

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: string[] };

/** A write-up not checked for this long fails CI: whether it's still true can't be automated. */
export const STALE_AFTER_MONTHS = 6;

const ajv = new Ajv2020({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile<PortfolioFrontmatter>(schema);

/** One readable line per error, naming the field, plus the offending key or the allowed values. */
function describe(error: ErrorObject): string {
  const params = error.params as { additionalProperty?: string; allowedValues?: unknown[] };
  const detail = params.additionalProperty
    ? ` (${params.additionalProperty})`
    : params.allowedValues
      ? ` (${params.allowedValues.join(', ')})`
      : '';
  return `${error.instancePath || '/'} ${error.message ?? 'is invalid'}${detail}`;
}

export function validatePortfolioFrontmatter(data: unknown): Validation<PortfolioFrontmatter> {
  return validate(data) ? { ok: true, value: data } : { ok: false, errors: (validate.errors ?? []).map(describe) };
}

/**
 * Reads a `.portfolio.md`: YAML frontmatter between `---` lines, validated against the schema, and
 * the Markdown after it. The YAML core schema keeps unquoted dates as strings.
 */
export function parsePortfolioFile(text: string): Validation<PortfolioFile> {
  const normalised = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = /^---\n(?:([\s\S]*?)\n)?---(?:\n|$)([\s\S]*)$/.exec(normalised);
  if (!match) return { ok: false, errors: ['The file must start with frontmatter between two --- lines'] };

  let data: unknown;
  try {
    data = parse(match[1] ?? '');
  } catch (error) {
    return { ok: false, errors: [`The frontmatter is not valid YAML: ${(error as Error).message.split('\n')[0]}`] };
  }
  const result = validatePortfolioFrontmatter(data);
  // `in` rather than `result.ok`: the blog compiles this file without strictNullChecks, where a boolean
  // discriminant doesn't narrow.
  if ('errors' in result) return result;
  return { ok: true, value: { frontmatter: result.value, body: match[2] } };
}

/**
 * Whether `lastReviewed` (YYYY-MM-DD) is more than STALE_AFTER_MONTHS calendar months before
 * `today`, by UTC date. A review on the 31st is due by the last day of the month 6 months on.
 */
export function isStale(lastReviewed: string, today: Date): boolean {
  const [year, month, day] = lastReviewed.split('-').map(Number);
  const targetMonth = month - 1 + STALE_AFTER_MONTHS;
  const lastDay = new Date(Date.UTC(year, targetMonth + 1, 0)).getUTCDate();
  const due = Date.UTC(year, targetMonth, Math.min(day, lastDay));
  const todayDate = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return todayDate > due;
}
