import { unstable_cache } from 'next/cache';
import { getSupabaseAdmin } from './supabaseAdmin';
import { BLOG_TAG, LIST_COLUMNS, type BlogListItem, type BlogPost } from './blog';

const REVALIDATE = 300; // seconds. Also refreshed instantly whenever a post is saved in the dashboard.

// A post is public when it is published, not in trash, and its publish date has passed
function publicQuery() {
  return getSupabaseAdmin()
    .from('blog_posts')
    .select(LIST_COLUMNS, { count: 'exact' })
    .eq('status', 'published')
    .is('deleted_at', null)
    .lte('published_at', new Date().toISOString());
}

const cached = <A extends unknown[], R>(fn: (...args: A) => Promise<R>, key: string) =>
  unstable_cache(fn, [key], { tags: [BLOG_TAG], revalidate: REVALIDATE });

// If the table is missing or the DB errors, the blog simply shows no posts instead of crashing the site
export const getPublishedPosts = cached(
  async (page: number, category: string, q: string, sort: string, perPage: number) => {
    try {
      const from = (page - 1) * perPage;
      let query = publicQuery();
      if (category) query = query.eq('category', category);

      // search in title, excerpt, category and the article text. Characters that have a meaning in filters are removed.
      const term = q.replace(/[,()%*\\"'`:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (term) {
        query = query.or(
          `title.ilike.%${term}%,excerpt.ilike.%${term}%,category.ilike.%${term}%,content.ilike.%${term}%`
        );
      }

      query =
        sort === 'oldest'
          ? query.order('published_at', { ascending: true })
          : sort === 'title'
          ? query.order('title', { ascending: true })
          : query.order('published_at', { ascending: false });

      const { data, count, error } = await query.range(from, from + perPage - 1);
      if (error) throw error;
      return { posts: (data || []) as BlogListItem[], total: count || 0 };
    } catch (err) {
      console.error('blog list failed:', err);
      return { posts: [] as BlogListItem[], total: 0 };
    }
  },
  'blog-published-posts'
);

export const getBlogCategories = cached(async () => {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('blog_posts')
      .select('category')
      .eq('status', 'published')
      .is('deleted_at', null)
      .lte('published_at', new Date().toISOString());
    if (error) throw error;
    const counts: Record<string, number> = {};
    (data || []).forEach((r: { category: string }) => {
      if (r.category) counts[r.category] = (counts[r.category] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  } catch (err) {
    console.error('blog categories failed:', err);
    return [] as { name: string; count: number }[];
  }
}, 'blog-categories');

export const getPostBySlug = cached(async (slug: string) => {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('blog_posts')
      .select('*')
      .eq('slug', slug)
      .eq('status', 'published')
      .is('deleted_at', null)
      .lte('published_at', new Date().toISOString())
      .maybeSingle();
    if (error) throw error;
    return (data as BlogPost | null) || null;
  } catch (err) {
    console.error('blog post failed:', err);
    return null;
  }
}, 'blog-post-by-slug');

export const getRelatedPosts = cached(async (category: string, excludeId: string) => {
  try {
    const { data, error } = await publicQuery()
      .neq('id', excludeId)
      .eq('category', category)
      .order('published_at', { ascending: false })
      .limit(3);
    if (error) throw error;
    return (data || []) as BlogListItem[];
  } catch {
    return [] as BlogListItem[];
  }
}, 'blog-related-posts');

export const getLatestPosts = cached(async (limit: number) => {
  try {
    const { data, error } = await publicQuery().order('published_at', { ascending: false }).limit(limit);
    if (error) throw error;
    return (data || []) as BlogListItem[];
  } catch {
    return [] as BlogListItem[];
  }
}, 'blog-latest-posts');

// Used by the draft preview page (admin only, never cached)
export async function getPostById(id: string) {
  const { data } = await getSupabaseAdmin().from('blog_posts').select('*').eq('id', id).maybeSingle();
  return (data as BlogPost | null) || null;
}

// Slugs + dates for the sitemap (posts marked noindex are left out)
export const getSitemapEntries = cached(async () => {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('blog_posts')
      .select('slug,updated_at,published_at,noindex')
      .eq('status', 'published')
      .is('deleted_at', null)
      .eq('noindex', false)
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false })
      .limit(5000);
    if (error) throw error;
    return (data || []) as { slug: string; updated_at: string; published_at: string }[];
  } catch (err) {
    console.error('blog sitemap failed:', err);
    return [] as { slug: string; updated_at: string; published_at: string }[];
  }
}, 'blog-sitemap-entries');
