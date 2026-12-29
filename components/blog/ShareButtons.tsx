'use client';

import { useState } from 'react';

export default function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);

  const links = [
    { label: 'LinkedIn', icon: 'ri-linkedin-fill', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { label: 'X', icon: 'ri-twitter-x-fill', href: `https://twitter.com/intent/tweet?url=${u}&text=${t}` },
    { label: 'Facebook', icon: 'ri-facebook-fill', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { label: 'WhatsApp', icon: 'ri-whatsapp-fill', href: `https://wa.me/?text=${t}%20${u}` },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  const btn =
    'w-9 h-9 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white hover:bg-white/[0.1] transition cursor-pointer';

  return (
    <div className="flex items-center gap-2">
      {links.map((l) => (
        <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${l.label}`} title={`Share on ${l.label}`} className={btn}>
          <i className={`${l.icon} text-base`} />
        </a>
      ))}
      <button type="button" onClick={copy} aria-label="Copy link" title="Copy link" className={btn}>
        <i className={copied ? 'ri-check-line text-base text-emerald-400' : 'ri-links-line text-base'} />
      </button>
    </div>
  );
}
