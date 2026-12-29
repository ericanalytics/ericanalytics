import Link from 'next/link';
import { formatPostDate, type BlogListItem } from '../../lib/blog';

export default function PostCard({ post, featured = false }: { post: BlogListItem; featured?: boolean }) {
  const excerpt = post.excerpt || '';
  const href = `/blog/${post.slug}`;

  if (featured) {
    return (
      <Link
        href={href}
        className="group grid lg:grid-cols-2 gap-0 bg-white/[0.03] border border-white/[0.08] rounded-3xl overflow-hidden hover:border-white/[0.2] transition-colors"
      >
        <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-[340px] bg-gradient-to-br from-[#60ccf1]/20 to-[#3372f1]/20">
          {post.featured_image && (
            <img
              src={post.featured_image}
              alt={post.featured_image_alt || post.title}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
            />
          )}
        </div>
        <div className="p-7 lg:p-10 flex flex-col justify-center">
          <span className="inline-block self-start text-xs font-medium text-[#60ccf1] bg-[#60ccf1]/10 border border-[#60ccf1]/25 rounded-full px-3 py-1">
            {post.category}
          </span>
          <h2 className="mt-4 text-2xl lg:text-3xl font-bold text-white leading-tight group-hover:text-[#60ccf1] transition-colors">
            {post.title}
          </h2>
          {excerpt && <p className="mt-4 text-white/65 leading-relaxed line-clamp-3">{excerpt}</p>}
          <p className="mt-6 text-sm text-white/45">
            {formatPostDate(post.published_at)} · {post.reading_minutes} min read
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="group flex flex-col bg-white/[0.03] border border-white/[0.08] rounded-2xl overflow-hidden hover:border-white/[0.2] transition-colors"
    >
      <div className="relative aspect-[16/10] bg-gradient-to-br from-[#60ccf1]/15 to-[#3372f1]/15 overflow-hidden">
        {post.featured_image && (
          <img
            src={post.featured_image}
            alt={post.featured_image_alt || post.title}
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
          />
        )}
      </div>
      <div className="p-6 flex flex-col flex-1">
        <span className="self-start text-xs font-medium text-[#60ccf1]">{post.category}</span>
        <h3 className="mt-2 text-lg font-semibold text-white leading-snug group-hover:text-[#60ccf1] transition-colors line-clamp-2">
          {post.title}
        </h3>
        {excerpt && <p className="mt-3 text-sm text-white/60 leading-relaxed line-clamp-3 flex-1">{excerpt}</p>}
        <p className="mt-5 text-xs text-white/40">
          {formatPostDate(post.published_at)} · {post.reading_minutes} min read
        </p>
      </div>
    </Link>
  );
}

// Horizontal card used by the list layout
export function PostRow({ post }: { post: BlogListItem }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group flex flex-col sm:flex-row bg-white/[0.03] border border-white/[0.08] rounded-2xl overflow-hidden hover:border-white/[0.2] transition-colors"
    >
      <div className="relative sm:w-[280px] md:w-[320px] shrink-0 aspect-[16/10] sm:aspect-auto sm:min-h-[190px] bg-gradient-to-br from-[#60ccf1]/15 to-[#3372f1]/15 overflow-hidden">
        {post.featured_image && (
          <img
            src={post.featured_image}
            alt={post.featured_image_alt || post.title}
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
          />
        )}
      </div>
      <div className="p-6 flex flex-col justify-center min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-medium text-[#60ccf1]">{post.category}</span>
          <span className="text-white/40">{formatPostDate(post.published_at)} · {post.reading_minutes} min read</span>
        </div>
        <h3 className="mt-2 text-xl font-semibold text-white leading-snug group-hover:text-[#60ccf1] transition-colors">{post.title}</h3>
        {post.excerpt && <p className="mt-3 text-sm text-white/60 leading-relaxed line-clamp-3">{post.excerpt}</p>}
        {post.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {post.tags.slice(0, 4).map((t) => (
              <span key={t} className="text-[11px] text-white/55 bg-white/[0.04] border border-white/10 rounded-full px-2.5 py-1">#{t}</span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
