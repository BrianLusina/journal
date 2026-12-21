import type { FC } from 'react';
import { ArticleCard } from '@brianlusina/ui';
import type { FeaturedPost } from '../../content/home';

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

type Props = { posts: FeaturedPost[]; postHref: (post: FeaturedPost) => string; allHref: string };

/** The featured posts as the blog's own cards, linking to the blog. */
export const FeaturedPosts: FC<Props> = ({ posts, postHref, allHref }) => {
  if (posts.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      <h2 className="text-3xl font-bold">Featured posts</h2>
      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {posts.map(post => (
          <ArticleCard
            key={post.id}
            href={postHref(post)}
            title={post.title}
            category={post.category}
            date={DATE_FORMAT.format(new Date(post.publishDate))}
            thumbnail={post.thumbnail}
          />
        ))}
      </div>
      <a href={allHref} className="mt-8 inline-block underline underline-offset-4 hover:text-primary">
        View all articles
      </a>
    </section>
  );
};
