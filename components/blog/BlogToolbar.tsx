'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { blogHref } from '../../lib/blogUrl';

type Props = {
  q: string;
  category: string;
  sort: string;
  view: string;
  total: number;
  defaults: { sort: string; view: string };
  showSearch: boolean;
  showSort: boolean;
  showLayout: boolean;
};

export default function BlogToolbar({ q, category, sort, view, total, defaults, showSearch, showSort, showLayout }: Props) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // keep the box in sync when the URL changes (back button, clearing filters)
  useEffect(() => setText(q), [q]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const go = (o: { q?: string; sort?: string; view?: string }) =>
    router.push(blogHref({ q, category, sort, view, page: 1, ...o }, defaults), { scroll: false });

  const onType = (v: string) => {
    setText(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ q: v.trim() }), 400);
  };

  const toggle = (active: boolean) =>
    `w-10 h-10 flex items-center justify-center rounded-lg transition ${
      active ? 'bg-white text-[#080808]' : 'text-white/60 hover:text-white hover:bg-white/[0.08]'
    }`;

  if (!showSearch && !showSort && !showLayout) return null;

  return (
    <div className="flex flex-col md:flex-row md:items-center gap-3 mb-6">
      {showSearch && (
        <form
          role="search"
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (timer.current) clearTimeout(timer.current);
            go({ q: text.trim() });
          }}
        >
          <i className="ri-search-line absolute left-4 top-1/2 -translate-y-1/2 text-white/40" aria-hidden="true" />
          <input
            type="search"
            value={text}
            onChange={(e) => onType(e.target.value)}
            placeholder="Search articles..."
            aria-label="Search articles"
            className="w-full bg-white/[0.04] border border-white/10 rounded-xl pl-11 pr-10 py-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#60ccf1]/60"
          />
          {text && (
            <button
              type="button"
              onClick={() => { setText(''); go({ q: '' }); }}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-white/50 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              &times;
            </button>
          )}
        </form>
      )}

      <div className="flex items-center gap-3">
        {showSort && (
          <select
            value={sort}
            onChange={(e) => go({ sort: e.target.value })}
            aria-label="Sort articles"
            className="bg-white/[0.04] border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-[#60ccf1]/60 cursor-pointer"
          >
            <option value="newest" className="text-[#111]">Newest first</option>
            <option value="oldest" className="text-[#111]">Oldest first</option>
            <option value="title" className="text-[#111]">Title A to Z</option>
          </select>
        )}

        {showLayout && (
          <div className="flex items-center gap-1 bg-white/[0.04] border border-white/10 rounded-xl p-1" role="group" aria-label="Layout">
            <Link href={blogHref({ q, category, sort, view: 'grid' }, defaults)} scroll={false} className={toggle(view === 'grid')} aria-label="Grid view" aria-pressed={view === 'grid'}>
              <i className="ri-layout-grid-line text-lg" />
            </Link>
            <Link href={blogHref({ q, category, sort, view: 'list' }, defaults)} scroll={false} className={toggle(view === 'list')} aria-label="List view" aria-pressed={view === 'list'}>
              <i className="ri-list-unordered text-lg" />
            </Link>
          </div>
        )}
      </div>
      <span className="sr-only" aria-live="polite">{total} articles found</span>
    </div>
  );
}
