'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { TocItem } from '../../lib/blog';

// Fixed header ke neeche ki line. Jo heading is line ko cross kar chuki, wahi active hai.
// (blog-prose.css me scroll-margin-top 120px hai, isliye thoda zyada rakha hai.)
const ACTIVE_OFFSET = 140;

export default function TableOfContents({ items }: { items: TocItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? '');
  const navRef = useRef<HTMLElement>(null);

  // Scroll ke hisaab se active heading
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = items[0]?.id ?? '';
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top > ACTIVE_OFFSET) break;
        current = item.id;
      }
      setActiveId(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items]);

  // Lambi list me active item sidebar ke andar dikhta rahe (page scroll nahi hota)
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!nav || !link) return;
    const n = nav.getBoundingClientRect();
    const l = link.getBoundingClientRect();
    if (l.top < n.top) nav.scrollTop -= n.top - l.top;
    else if (l.bottom > n.bottom) nav.scrollTop += l.bottom - n.bottom;
  }, [activeId]);

  // Click par sirf scroll, URL me #heading nahi judega
  const handleClick = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // naye tab me kholna chale
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView(); // smooth scroll globals.css se aata hai
    if (window.location.hash) {
      // URL me pehle se # laga ho to hata do
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  };

  return (
    <nav ref={navRef} aria-label="Table of contents" className="sticky top-[120px] max-h-[calc(100vh-160px)] overflow-y-auto">
      <p className="text-xs uppercase tracking-[0.18em] text-white/40 font-medium mb-4">On this page</p>
      <ul className="space-y-1 border-l border-white/[0.1]">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                onClick={(e) => handleClick(e, item.id)}
                aria-current={active ? 'location' : undefined}
                className={`block -ml-px border-l-2 py-1.5 pr-2 text-sm leading-snug transition-colors ${
                  item.level === 3 ? 'pl-7' : 'pl-4'
                } ${
                  active
                    ? 'border-[#60ccf1] bg-[#60ccf1]/10 text-[#60ccf1] font-semibold'
                    : 'border-transparent text-white/60 hover:text-white'
                }`}
              >
                {item.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
