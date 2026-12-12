import { isStale, parsePortfolioFile, STALE_AFTER_MONTHS } from './portfolio';

/**
 * Every problem with a repo's `.portfolio.md` (`null` when it has none), as the portfolio CI
 * workflow reports them. An empty list means the file passes.
 */
export function checkPortfolio(text: string | null, today: Date): string[] {
  if (text === null) return ['.portfolio.md not found at the repo root'];
  const result = parsePortfolioFile(text);
  if (!result.ok) return result.errors;
  const { lastReviewed } = result.value.frontmatter;
  return isStale(lastReviewed, today)
    ? [`lastReviewed is ${lastReviewed}, more than ${STALE_AFTER_MONTHS} months ago: check the write-up is still true, then update lastReviewed`]
    : [];
}
