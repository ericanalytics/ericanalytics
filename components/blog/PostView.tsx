import Link from 'next/link';
import Header from '../feature/Header';
import Footer from '../feature/Footer';
import JsonLd from '../JsonLd';
import CodeCopy from './CodeCopy';
import ShareButtons from './ShareButtons';
import PostCard from './PostCard';
import TableOfContents from './TableOfContents';
import PostFaqs from './PostFaqs';
import ImageLightbox from './ImageLightbox';
import type { BlogSettings } from '../../lib/blogSettings';
import {
  SITE_URL,
  formatPostDate,
  makeExcerpt,
  postUrl,
  renderPostContent,
  type BlogListItem,
  type BlogPost,
} from '../../lib/blog';

export default function PostView({
  post,
  related,
  preview = false,
}: {
  post: BlogPost;
  related: BlogListItem[];
  settings: BlogSettings;
  preview?: boolean;
}) {
  const { html, toc } = renderPostContent(post.content);
  const faqs = post.faqs || [];
  if (faqs.length && post.faq_heading) toc.push({ id: 'post-faqs', text: post.faq_heading, level: 2 });
  const url = postUrl(post.slug);
  const image = post.og_image || post.featured_image || `${SITE_URL}/images/eric-analytics/og-image.png`;
  const description = post.meta_description || post.excerpt || makeExcerpt(post.content);
  const showToc = toc.length >= 3;
  const isEric = post.author_name.trim().toLowerCase() === 'eric case';

  const blogPosting = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    url: post.canonical_url || url,
    image: [image],
    datePublished: post.published_at || post.created_at,
    dateModified: post.updated_at,
    articleSection: post.category,
    keywords: post.tags.join(', '),
    author: { '@type': 'Person', name: post.author_name, url: SITE_URL },
    publisher: {
      '@type': 'Organization',
      name: 'Eric Analytics',
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/images/eric-analytics/logo.png` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': post.canonical_url || url },
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog` },
      { '@type': 'ListItem', position: 3, name: post.title, item: url },
    ],
  };

  return (
    <>
      {!preview && <JsonLd data={blogPosting} />}
      {!preview && <JsonLd data={breadcrumbs} />}
      {!preview && faqs.length > 0 && <JsonLd data={faqSchema} />}
      <Header />
      <CodeCopy />
      <ImageLightbox />

      {preview && (
        <div className="fixed top-[96px] inset-x-0 z-40 bg-amber-400 text-black text-sm font-medium text-center py-2 px-4">
          Preview ({post.status === 'published' ? 'published' : 'draft'}). Only you can see this page.
        </div>
      )}

      <main className={`pt-[96px] ${preview ? 'mt-9' : ''}`}>
        <article>
          <header className="max-w-[860px] mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-8">
            <nav aria-label="Breadcrumb" className="text-sm text-white/45 mb-6 flex flex-wrap items-center gap-2">
              <Link href="/" className="hover:text-white transition-colors">Home</Link>
              <span aria-hidden="true">/</span>
              <Link href="/blog" className="hover:text-white transition-colors">Blog</Link>
              <span aria-hidden="true">/</span>
              <Link href={`/blog?category=${encodeURIComponent(post.category)}`} className="hover:text-white transition-colors">
                {post.category}
              </Link>
            </nav>

            <h1 className="text-3xl sm:text-5xl font-bold text-white leading-[1.12] tracking-tight">{post.title}</h1>

            {post.excerpt && <p className="mt-5 text-lg sm:text-xl text-white/65 leading-relaxed">{post.excerpt}</p>}

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-white/55">
              <div className="flex items-center gap-3">
                {isEric ? (
                  <img src="/images/eric-analytics/eric_case.jpg" alt={post.author_name} className="w-10 h-10 rounded-full object-cover border border-white/10" />
                ) : (
                  <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#60ccf1]/30 to-[#3372f1]/30 border border-white/10 flex items-center justify-center text-white font-semibold">
                    {post.author_name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="text-white font-medium">{post.author_name}</span>
              </div>
              <time dateTime={post.published_at || post.created_at}>{formatPostDate(post.published_at || post.created_at)}</time>
              <span>{post.reading_minutes} min read</span>
            </div>
          </header>

          {post.featured_image && (
            <div className="max-w-[1060px] mx-auto px-4 sm:px-6">
              <img
                src={post.featured_image}
                alt={post.featured_image_alt || post.title}
                className="w-full aspect-[16/9] object-cover rounded-3xl border border-white/[0.08]"
              />
            </div>
          )}

          <div className={`mx-auto px-4 sm:px-6 mt-12 sm:mt-14 ${showToc ? 'max-w-[1060px] lg:grid lg:grid-cols-[minmax(0,1fr)_250px] lg:gap-14' : 'max-w-[760px]'}`}>
            <div className="min-w-0 max-w-[760px] mx-auto lg:mx-0 w-full">
              <div className="blog-prose" dangerouslySetInnerHTML={{ __html: html }} />

              {faqs.length > 0 && <PostFaqs faqs={faqs} heading={post.faq_heading || ''} />}

              {post.tags.length > 0 && (
                <div className="mt-12 flex flex-wrap gap-2">
                  {post.tags.map((t) => (
                    <span key={t} className="text-xs text-white/65 bg-white/[0.04] border border-white/10 rounded-full px-3 py-1.5">
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              {!preview && (
                <div className="mt-8 pt-8 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
                  <span className="text-sm text-white/55">Share this article</span>
                  <ShareButtons url={url} title={post.title} />
                </div>
              )}

              {post.cta_title && (
                <section aria-labelledby="post-cta-title" className="mt-12 rounded-2xl border border-white/[0.14] bg-black p-5 sm:p-6">
                  <h2 id="post-cta-title" className="text-xl sm:text-2xl font-bold text-white leading-snug">
                    {post.cta_title}
                  </h2>
                  {post.cta_text && <p className="mt-3 text-base sm:text-lg text-white/85 leading-relaxed">{post.cta_text}</p>}
                  {post.cta_label && (
                    <Link
                      href={post.cta_link || '/#contact'}
                      className="group mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.12] px-6 py-4 text-center text-base sm:text-lg font-semibold text-white transition-colors hover:bg-white/[0.2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60ccf1]"
                    >
                      {post.cta_label}
                      <span aria-hidden="true" className="transition-transform group-hover:translate-x-1 motion-reduce:transform-none">→</span>
                    </Link>
                  )}
                </section>
              )}
            </div>

            {showToc && (
              <aside className="hidden lg:block">
                <TableOfContents items={toc} />
              </aside>
            )}
          </div>
        </article>

        {related.length > 0 && (
          <section className="max-w-[1180px] mx-auto px-4 sm:px-6 mt-20 sm:mt-28">
            <h2 className="text-2xl font-bold text-white mb-8">Keep reading</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {related.map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
            </div>
          </section>
        )}

        <div className="h-24" />
      </main>

      <Footer />
    </>
  );
}