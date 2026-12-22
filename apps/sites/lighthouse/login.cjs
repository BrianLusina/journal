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
    // The error message would contain the URL, and with it the secret.
    const response = await page.goto(`${origin}/?${bypass}`).catch(() => {
      throw new Error(`Bypass request to ${origin} failed`);
    });
    if (!response?.ok()) throw new Error(`Bypass request to ${origin} returned ${response?.status()}`);
  }
  await page.close();
};
