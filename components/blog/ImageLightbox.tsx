'use client';

import { useEffect, useState } from 'react';

// Article ki image par click karne se popup khulta hai
export default function ImageLightbox() {
  const [image, setImage] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = e.target;
      // jis image par link laga hai, wahan link hi chalega
      if (!(el instanceof HTMLImageElement) || !el.closest('.blog-prose') || el.closest('a')) return;
      setImage({ src: el.currentSrc || el.src, alt: el.alt });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    if (!image) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setImage(null);
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [image]);

  return (
    <>
      <style>{'.blog-prose img:not(a img) { cursor: zoom-in; }'}</style>
      {image && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={image.alt || 'Image preview'}
          onClick={() => setImage(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 cursor-zoom-out"
        >
          <button
            type="button"
            autoFocus
            aria-label="Close"
            className="absolute top-4 right-4 h-11 w-11 rounded-full bg-white/10 text-2xl text-white hover:bg-white/20"
          >
            ✕
          </button>
          <img
            src={image.src}
            alt={image.alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-full rounded-xl object-contain cursor-default"
          />
        </div>
      )}
    </>
  );
}