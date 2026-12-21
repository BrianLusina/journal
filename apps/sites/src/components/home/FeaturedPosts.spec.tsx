// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import type { FeaturedPost } from '../../content/home';
import { FeaturedPosts } from './FeaturedPosts';

const post = (over: Partial<FeaturedPost> = {}): FeaturedPost => ({
  id: 'p1',
  slug: 'first',
  title: 'First post',
  category: 'Tech',
  publishDate: '2024-03-01',
  ...over,
});

const props = { postHref: (p: FeaturedPost) => `https://blog.example.com/article/${p.id}/${p.slug}`, allHref: 'https://blog.example.com/articles' };

describe('FeaturedPosts', () => {
  it('links each post to the blog', () => {
    render(<FeaturedPosts posts={[post(), post({ id: 'p2', slug: 'second', title: 'Second post' })]} {...props} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Featured posts' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /First post/ })).toHaveAttribute('href', 'https://blog.example.com/article/p1/first');
    expect(screen.getByRole('link', { name: /Second post/ })).toHaveAttribute('href', 'https://blog.example.com/article/p2/second');
  });

  it('shows the publish date as the blog does, not as an ISO string', () => {
    render(<FeaturedPosts posts={[post({ publishDate: '2026-03-14T09:00:00.000Z' })]} {...props} />);

    expect(screen.getByText('March 14, 2026')).toBeInTheDocument();
    expect(screen.queryByText('2026-03-14T09:00:00.000Z')).not.toBeInTheDocument();
  });

  it("links View all articles to the blog's articles page", () => {
    render(<FeaturedPosts posts={[post()]} {...props} />);

    expect(screen.getByRole('link', { name: 'View all articles' })).toHaveAttribute('href', props.allHref);
  });

  it('renders nothing without posts', () => {
    const { container } = render(<FeaturedPosts posts={[]} {...props} />);

    expect(container).toBeEmptyDOMElement();
  });
});
