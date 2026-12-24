import { test, expect } from '@playwright/test';
import { sitemapPaths, requireDenylist } from './pages';

test('sitemapPaths returns each loc pathname once, in order', () => {
  const xml = `<?xml version="1.0"?><urlset>
    <url><loc>https://brianlusina.com/contact</loc><lastmod>2026-01-01</lastmod></url>
    <url><loc>https://brianlusina.com/</loc></url>
    <url><loc>https://brianlusina.com/contact</loc></url>
    <url><xhtml:link href="https://brianlusina.com/other"/></url>
  </urlset>`;
  expect(sitemapPaths(xml)).toEqual(['/contact', '/']);
});

test('sitemapPaths drops the query and finds nothing in a document without locs', () => {
  expect(sitemapPaths('<loc>https://brianlusina.com/a?x=1</loc>')).toEqual(['/a']);
  expect(sitemapPaths('<html></html>')).toEqual([]);
});

test('requireDenylist throws in CI when the denylist is empty', () => {
  expect(() => requireDenylist({ CI: 'true' })).toThrow('PII_DENYLIST is empty: set the repository secret');
  expect(() => requireDenylist({ CI: 'true', PII_DENYLIST: '  \n ' })).toThrow('PII_DENYLIST is empty');
});

test('requireDenylist allows an empty denylist outside CI', () => {
  expect(requireDenylist({})).toEqual([]);
});

test('requireDenylist parses the entries', () => {
  expect(requireDenylist({ PII_DENYLIST: 'a\nb' })).toEqual(['a', 'b']);
  expect(requireDenylist({ CI: 'true', PII_DENYLIST: 'a' })).toEqual(['a']);
});
