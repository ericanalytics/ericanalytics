import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PostView from '../../../components/blog/PostView';
import { SITE_URL, makeExcerpt } from '../../../lib/blog';
import { getPostBySlug, getRelatedPosts } from '../../../lib/blogData';
import { getBlogSettings } from '../../../lib/blogSettings';

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 300;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return { title: 'Post not found', robots: { index: false, follow: false } };

  const title = post.meta_title || `${post.title} | Eric Analytics`;
  const description = post.meta_description || post.excerpt || makeExcerpt(post.content);
  const image = post.og_image || post.featured_image || `${SITE_URL}/images/eric-analytics/og-image.png`;
  const canonical = post.canonical_url || `/blog/${post.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: post.noindex ? { index: false, follow: true } : undefined,
    openGraph: {
      type: 'article',
      title,
      description,
      url: post.canonical_url || `${SITE_URL}/blog/${post.slug}`,
      images: [image],
      publishedTime: post.published_at || undefined,
      modifiedTime: post.updated_at,
      authors: [post.author_name],
      section: post.category,
      tags: post.tags,
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) notFound();
  const [related, settings] = await Promise.all([getRelatedPosts(post.category, post.id), getBlogSettings()]);
  return <PostView post={post} related={related} settings={settings} />;
}
