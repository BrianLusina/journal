// LHCI puppeteerScript: runs once in the browser Lighthouse then audits; settings.disableStorageReset
// keeps the cookies it sets.
// - The `site` cookie picks home or folio; without it a preview serves a landing page.
// - The Vercel bypass goes in a query string to the deployment's own origin, which sets a cookie for
//   that origin only. A header (Lighthouse's extraHeaders) would reach every host the page loads.
module.exports = async (browser, { url }) => {
  const { origin } = new URL(url);
  const page = await browser.newPage();
  await page.setCookie({ name: 'site', value: process.env.LHCI_SITE, url: origin });
  if (process.env.LHCI_BYPASS) {
    const bypass = new URLSearchParams({
      'x-vercel-protection-bypass': process.env.LHCI_BYPASS,
      'x-vercel-set-bypass-cookie': 'true',
    });
    // This visit is not a page view: keep it out of Sentry (lighthouserc's blockedUrlPatterns covers
    // only the audit). The page is closed below, so the interception never reaches the audit.
    await page.setRequestInterception(true);
    page.on('request', request => {
      if (/\.ingest\.([a-z]+\.)?sentry\.io$/.test(new URL(request.url()).hostname)) request.abort();
      else request.continue();
    });
    // Puppeteer's error message would contain the URL, and with it the secret: report its name only.
    const response = await page.goto(`${origin}/?${bypass}`).catch(err => {
      throw new Error(`Bypass request to ${origin} failed (${err.name})`);
    });
    if (!response?.ok()) throw new Error(`Bypass request to ${origin} returned ${response?.status()}`);
    // Vercel redirects away from the bypass URL once it sets the cookie. A page still on it would
    // have run its scripts with the secret in location.href.
    if (new URL(page.url()).searchParams.has('x-vercel-protection-bypass')) {
      throw new Error(`Bypass request to ${origin} did not redirect away from the secret`);
    }
  }
  await page.close();
};
