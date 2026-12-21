import { isContentfulConfigured } from './contentful/client';
import { contentfulSource } from './contentful/source';
import { isNotionConfigured } from './notion/client';
import { notionSource } from './notion/source';
import { isSanityConfigured } from './sanity/client';
import { sanitySource } from './sanity/source';
import { postSourcesFromEnv } from './sources';

vi.mock('./notion/client', () => ({ isNotionConfigured: vi.fn() }));
vi.mock('./contentful/client', () => ({ isContentfulConfigured: vi.fn() }));
vi.mock('./sanity/client', () => ({ isSanityConfigured: vi.fn() }));
vi.mock('./notion/source', () => ({ notionSource: { name: 'notion' } }));
vi.mock('./contentful/source', () => ({ contentfulSource: { name: 'contentful' } }));
vi.mock('./sanity/source', () => ({ sanitySource: { name: 'sanity' } }));

const configure = (notion: boolean, contentful: boolean, sanity: boolean) => {
  vi.mocked(isNotionConfigured).mockReturnValue(notion);
  vi.mocked(isContentfulConfigured).mockReturnValue(contentful);
  vi.mocked(isSanityConfigured).mockReturnValue(sanity);
};

describe('postSourcesFromEnv', () => {
  it('returns the configured sources in notion, contentful, sanity order', () => {
    configure(true, true, true);
    expect(postSourcesFromEnv()).toEqual([notionSource, contentfulSource, sanitySource]);
    configure(false, true, true);
    expect(postSourcesFromEnv()).toEqual([contentfulSource, sanitySource]);
  });

  it('returns none when nothing is configured', () => {
    configure(false, false, false);
    expect(postSourcesFromEnv()).toEqual([]);
  });
});
