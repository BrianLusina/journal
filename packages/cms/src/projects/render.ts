import { imageUrl, type ImageRef } from '@brianlusina/media';
import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';

/** Maps a body's links and images to where they are served. `null` drops the link (keeping its text) or the image. */
export type Resolver = { link(href: string): string | null; image(src: string): ImageRef | null };

export const BODY_IMAGE_WIDTH = 1200;

const ALERT = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i;
const SCHEMES = ['http', 'https', 'mailto'];

const md = new MarkdownIt({ html: true, linkify: true });

// GitHub's alerts: a blockquote whose first line is [!TYPE] becomes a titled callout.
md.core.ruler.after('block', 'github_alerts', state => {
  const { tokens } = state;
  for (let i = 0; i < tokens.length; i++) {
    const [open, paragraph, inline] = [tokens[i], tokens[i + 1], tokens[i + 2]];
    if (open.type !== 'blockquote_open' || paragraph?.type !== 'paragraph_open' || inline?.type !== 'inline') continue;
    const match = ALERT.exec(inline.content);
    if (!match) continue;
    const type = match[1].toLowerCase();
    let depth = 0;
    for (let j = i; j < tokens.length; j++) {
      if (tokens[j].type === 'blockquote_open') depth++;
      if (tokens[j].type === 'blockquote_close' && --depth === 0) {
        tokens[j].tag = 'div';
        break;
      }
    }
    open.tag = 'div';
    open.attrSet('class', `markdown-alert markdown-alert-${type}`);
    const title = new state.Token('html_block', '', 0);
    title.content = `<p class="markdown-alert-title">${type[0].toUpperCase()}${type.slice(1)}</p>\n`;
    inline.content = inline.content.slice(match[0].length);
    // A title on a line of its own leaves an empty paragraph behind.
    tokens.splice(i + 1, inline.content ? 0 : 3, title);
  }
});

function schemeAllowed(url: string): boolean {
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url);
  return !scheme || SCHEMES.includes(scheme[1].toLowerCase());
}

// A tag sanitize-html doesn't allow: it is removed and its text kept.
const DROP = { tagName: 'dropped', attribs: {} };

/** Renders Markdown (with raw HTML) to sanitised HTML, sending every link and image through `resolve`. */
export function renderMarkdown(markdown: string, resolve: Resolver): string {
  return sanitizeHtml(md.render(markdown), {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'details', 'summary'],
    allowedAttributes: {
      a: ['href', 'title'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'decoding'],
    },
    allowedClasses: { div: ['markdown-alert', 'markdown-alert-*'], p: ['markdown-alert-*'], code: ['language-*'] },
    allowedSchemes: SCHEMES,
    transformTags: {
      a: (tagName, attribs) => {
        const { href } = attribs;
        if (!href || href.startsWith('#')) return { tagName, attribs };
        const resolved = schemeAllowed(href) ? resolve.link(href) : null;
        return resolved === null ? DROP : { tagName, attribs: { ...attribs, href: resolved } };
      },
      img: (tagName, attribs) => {
        const ref = attribs.src && schemeAllowed(attribs.src) ? resolve.image(attribs.src) : null;
        if (!ref) return DROP;
        return {
          tagName,
          attribs: {
            src: imageUrl(ref, { width: BODY_IMAGE_WIDTH }),
            alt: attribs.alt ?? ref.alt,
            loading: 'lazy',
            decoding: 'async',
            ...(ref.width ? { width: String(ref.width) } : {}),
            ...(ref.height ? { height: String(ref.height) } : {}),
          },
        };
      },
    },
  });
}

/** Every image source in `markdown`, Markdown and raw HTML alike, in document order. */
export function collectImageSources(markdown: string): string[] {
  const sources: string[] = [];
  renderMarkdown(markdown, {
    link: () => null,
    image: src => {
      sources.push(src);
      return null;
    },
  });
  return sources;
}
