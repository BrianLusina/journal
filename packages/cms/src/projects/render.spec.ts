import type { ImageRef } from '@brianlusina/media';
import { collectImageSources, renderMarkdown, type Resolver } from './render';

const resolver: Resolver = {
  link: href => `https://x.dev/${href}`,
  image: (src): ImageRef => ({ id: src, alt: '', locator: { kind: 'remote', url: `https://img.dev/${src}` } }),
};

describe('renderMarkdown', () => {
  it.each(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'])('renders a %s alert as a callout', type => {
    const html = renderMarkdown(`> [!${type}]\n> Keep the token server-side.`, resolver);
    expect(html).toContain(`<div class="markdown-alert markdown-alert-${type.toLowerCase()}">`);
    expect(html).toContain(`<p class="markdown-alert-title">${type[0]}${type.slice(1).toLowerCase()}</p>`);
    expect(html).toContain('Keep the token server-side.');
  });
  it('renders tables', () => expect(renderMarkdown('|a|b|\n|-|-|\n|1|2|', resolver)).toContain('<table>'));
  it('leaves a mermaid block as code', () =>
    expect(renderMarkdown('```mermaid\ngraph TD; A-->B\n```', resolver)).toContain('<pre><code class="language-mermaid">'));
  it('strips scripts, handlers and javascript: URLs', () => {
    const html = renderMarkdown(
      '<script>alert(1)</script><a href="javascript:alert(1)" onclick="x">a</a><img src="x.png" onerror="y">',
      resolver,
    );
    for (const bad of ['<script', 'onclick', 'onerror', 'javascript:']) expect(html).not.toContain(bad);
  });
  it('rewrites relative links and keeps anchors', () => {
    const html = renderMarkdown('[docs](docs/setup.md) [top](#top)', resolver);
    expect(html).toContain('href="https://x.dev/docs/setup.md"');
    expect(html).toContain('href="#top"');
  });
  it('turns a refused link into its text', () => {
    const html = renderMarkdown('[docs](docs/setup.md)', { ...resolver, link: () => null });
    expect(html).not.toContain('<a');
    expect(html).toContain('docs');
  });
  it('rewrites Markdown and raw HTML images', () => {
    const html = renderMarkdown('![a](img/a.png)\n\n<img src="img/b.png" alt="b">', resolver);
    expect(html).toContain('src="https://img.dev/img/a.png"');
    expect(html).toContain('src="https://img.dev/img/b.png"');
    expect(html).toContain('loading="lazy"');
  });
  it('drops a refused image', () =>
    expect(renderMarkdown('![a](img/a.png)', { ...resolver, image: () => null })).not.toContain('<img'));
});

describe('collectImageSources', () => {
  it('collects image sources from Markdown and HTML', () =>
    expect(collectImageSources('![a](img/a.png)\n\n<img src="img/b.png">')).toEqual(['img/a.png', 'img/b.png']));
});
