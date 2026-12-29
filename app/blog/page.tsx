import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '../../components/feature/Header';
import Footer from '../../components/feature/Footer';
import PostCard, { PostRow } from '../../components/blog/PostCard';
import BlogToolbar from '../../components/blog/BlogToolbar';
import JsonLd from '../../components/JsonLd';
import { SITE_URL } from '../../lib/blog';
import { blogHref } from '../../lib/blogUrl';
import { getBlogSettings } from '../../lib/blogSettings';
import { getBlogCategories, getPublishedPosts } from '../../lib/blogData';

type SP = { page?: string; category?: string; q?: string; sort?: string; view?: string };
type Props = { searchParams: Promise<SP> };

const SORTS = ['newest', 'oldest', 'title'];

async function readParams(sp: SP) {
  const settings = await getBlogSettings();
  const page = Math.max(1, Math.min(500, parseInt(sp.page || '1', 10) || 1));
  const category = (sp.category || '').slice(0, 60);
  const q = (sp.q || '').slice(0, 80).trim();
  const sort = SORTS.includes(sp.sort || '') ? (sp.sort as string) : settings.default_sort;
  const view = sp.view === 'grid' || sp.view === 'list' ? sp.view : settings.default_layout;
  return { settings, page, category, q, sort, view };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { settings, page, category, q, sort, view } = await readParams(await searchParams);
  const defaults = { sort: settings.default_sort, view: settings.default_layout };

  const baseTitle = settings.meta_title;
  const title = category ? `${category} Articles | Eric Analytics Blog` : baseTitle;
  // filtered, sorted and searched pages are not indexed; the main /blog page and its category pages are
  const canonical = blogHref({ category, page }, defaults);
  const image = settings.og_image || `${SITE_URL}/images/eric-analytics/og-image.png`;
  const filtered = !!q || sort !== settings.default_sort || view !== settings.default_layout;

  return {
    title: page > 1 ? `${title} (Page ${page})` : title,
    description: settings.meta_description,
    alternates: { canonical },
    robots: settings.noindex || filtered ? { index: false, follow: true } : undefined,
    openGraph: {
      title,
      description: settings.meta_description,
      type: 'website',
      url: `${SITE_URL}${canonical}`,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, description: settings.meta_description, images: [image] },
  };
}

export const revalidate = 300;

function pageList(current: number, total: number) {
  const nums = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = Array.from(nums).filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: (number | '...')[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push('...');
    out.push(n);
  });
  return out;
}

export default async function BlogIndex({ searchParams }: Props) {
  const { settings, page, category, q, sort, view } = await readParams(await searchParams);
  const defaults = { sort: settings.default_sort, view: settings.default_layout };

  const [{ posts, total }, categories] = await Promise.all([
    getPublishedPosts(page, category, q, sort, settings.posts_per_page),
    getBlogCategories(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / settings.posts_per_page));
  const hasFilters = !!q || !!category;
  const showFeatured = settings.show_featured && page === 1 && !hasFilters && sort === 'newest' && posts.length >= 4; // with only a few posts a big featured card looks odd, so everything stays in the grid
  const [first, ...rest] = posts;
  const gridPosts = showFeatured ? rest : posts;

  const href = (o: { q?: string; category?: string; page?: number }) =>
    blogHref({ q, category, sort, view, page: 1, ...o }, defaults);

  const pill = (active: boolean) =>
    `px-4 py-2 rounded-xl text-sm border transition ${
      active ? 'bg-white text-[#080808] border-white font-semibold' : 'border-white/10 text-white/70 hover:bg-white/[0.06]'
    }`;

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Blog',
          name: settings.hero_heading,
          url: `${SITE_URL}/blog`,
          description: settings.meta_description,
          publisher: { '@type': 'Organization', name: 'Eric Analytics', url: SITE_URL },
        }}
      />
      <Header />
      <main className="pt-[96px]">
        <section className="relative overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-blue-500/[0.08] rounded-full blur-[150px] pointer-events-none" />
          <div className="relative max-w-[1180px] mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-10 text-center">
            {settings.hero_eyebrow && (
              <p className="text-xs uppercase tracking-[0.25em] text-[#60ccf1] font-medium">{settings.hero_eyebrow}</p>
            )}
            <h1 className="mt-4 text-4xl sm:text-6xl font-bold text-white tracking-tight leading-[1.08]">
              {category || settings.hero_heading}
            </h1>
            {(category || settings.hero_subheading) && (
              <p className="mt-5 text-lg text-white/60 max-w-2xl mx-auto leading-relaxed">
                {category ? `Articles filed under ${category}.` : settings.hero_subheading}
              </p>
            )}
          </div>
        </section>

        <section className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-24">
          <BlogToolbar
            q={q}
            category={category}
            sort={sort}
            view={view}
            total={total}
            defaults={defaults}
            showSearch={settings.show_search}
            showSort={settings.show_sort}
            showLayout={settings.show_layout_switch}
          />

          {settings.show_categories && categories.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-8">
              <Link href={href({ category: '' })} className={pill(!category)}>All</Link>
              {categories.map((c) => (
                <Link key={c.name} href={href({ category: c.name })} className={pill(category === c.name)}>
                  {c.name}
                  <span className="ml-2 text-xs opacity-50">{c.count}</span>
                </Link>
              ))}
            </div>
          )}

          {(hasFilters || total > 0) && (
            <div className="flex flex-wrap items-center gap-3 mb-6 text-sm text-white/50">
              <span>
                {total} {total === 1 ? 'article' : 'articles'}
                {q ? ` for "${q}"` : ''}
                {category && !q ? ` in ${category}` : q && category ? ` in ${category}` : ''}
              </span>
              {hasFilters && (
                <Link href={blogHref({ sort, view }, defaults)} className="text-[#60ccf1] hover:underline">
                  Clear filters
                </Link>
              )}
            </div>
          )}

          {posts.length === 0 ? (
            <div className="text-center py-24 border border-dashed border-white/[0.12] rounded-3xl">
              <p className="text-xl font-semibold text-white">{hasFilters ? 'No articles match your search' : settings.empty_title}</p>
              <p className="mt-2 text-white/50">
                {hasFilters ? 'Try a different keyword or clear the filters.' : settings.empty_text}
              </p>
              {hasFilters && (
                <Link href={blogHref({ sort, view }, defaults)} className="inline-block mt-6 text-[#60ccf1] hover:underline">
                  View all articles
                </Link>
              )}
            </div>
          ) : (
            <>
              {showFeatured && (
                <div className="mb-8">
                  <PostCard post={first} featured />
                </div>
              )}
              {view === 'list' ? (
                <div className="flex flex-col gap-5">
                  {gridPosts.map((p) => (
                    <PostRow key={p.id} post={p} />
                  ))}
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {gridPosts.map((p) => (
                    <PostCard key={p.id} post={p} />
                  ))}
                </div>
              )}
            </>
          )}

          {totalPages > 1 && (
            <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-2 flex-wrap">
              {page > 1 && (
                <Link href={href({ page: page - 1 })} className={pill(false)} rel="prev">Previous</Link>
              )}
              {pageList(page, totalPages).map((n, i) =>
                n === '...' ? (
                  <span key={`gap-${i}`} className="px-2 text-white/40">...</span>
                ) : (
                  <Link key={n} href={href({ page: n })} className={pill(n === page)} aria-current={n === page ? 'page' : undefined}>
                    {n}
                  </Link>
                )
              )}
              {page < totalPages && (
                <Link href={href({ page: page + 1 })} className={pill(false)} rel="next">Next</Link>
              )}
            </nav>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
