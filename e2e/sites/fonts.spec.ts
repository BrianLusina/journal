import { test, expect } from './fixtures';

// The fonts come from the site's own origin, with fallbacks sized to match them, so swapping them in
// doesn't move the page (folio's Lighthouse CLS was 0.22 with Google Fonts' display=swap).
test('loads its fonts from its own origin, each with a metric-matched fallback', async ({ page, baseURL }) => {
  const fontHosts = new Set<string>();
  page.on('request', request => {
    if (request.resourceType() === 'font' || request.url().includes('fonts.googleapis.com')) {
      fontHosts.add(new URL(request.url()).host);
    }
  });

  await page.goto('/', { waitUntil: 'networkidle' });

  expect([...fontHosts]).toEqual([new URL(baseURL!).host]);
  const fallbacks = await page.evaluate(() =>
    [...document.styleSheets]
      .flatMap(sheet => [...sheet.cssRules])
      .filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
      .filter(rule => rule.style.getPropertyValue('font-family').includes('fallback'))
      .map(rule => ({ family: rule.style.getPropertyValue('font-family'), sizeAdjust: rule.style.getPropertyValue('size-adjust') })),
  );
  for (const name of ['Inter', 'Merriweather']) {
    expect(fallbacks.find(face => face.family.includes(name))?.sizeAdjust, `${name} fallback`).toMatch(/%$/);
  }
  const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(bodyFont).toMatch(/^"?Inter-\w+"?, "?Inter-\w+ fallback/);
});
