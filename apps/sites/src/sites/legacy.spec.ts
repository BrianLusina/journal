import { legacyFolioPath, RESERVED_SLUGS } from './legacy';

describe('legacyFolioPath', () => {
  it.each([
    ['/projects/oss', '/?kind=oss'],
    ['/projects/work/', '/?kind=work'],
    ['/projects/oss/Journal', '/projects/journal'],
    ['/projects/work/My%20App', '/projects/my%20app'],
    ['/projects/oss/Journal/', '/projects/journal'],
  ])('maps %s to %s', (old, current) => {
    expect(legacyFolioPath(old)).toBe(current);
  });

  it.each(['/projects/journal', '/', '/projects/oss/a/b', '/projects/oss/a%2Fb', '/projects/other/x', '/projects/oss/%E0%A4%A'])(
    'leaves %s alone',
    pathname => {
      expect(legacyFolioPath(pathname)).toBeNull();
    },
  );

  it('reserves the old kind segments', () => {
    expect(RESERVED_SLUGS).toEqual(['oss', 'work']);
  });
});
