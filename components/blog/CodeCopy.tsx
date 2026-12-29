'use client';

import { useEffect } from 'react';

// Adds a "Copy" button to every code block inside an article
export default function CodeCopy() {
  useEffect(() => {
    const blocks = document.querySelectorAll<HTMLElement>('.blog-prose pre');
    blocks.forEach((pre) => {
      if (pre.querySelector('.code-copy')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy';
      btn.textContent = 'Copy';
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(pre.querySelector('code')?.textContent || '');
          btn.textContent = 'Copied';
        } catch {
          btn.textContent = 'Press Ctrl+C';
        }
        setTimeout(() => (btn.textContent = 'Copy'), 1800);
      });
      pre.appendChild(btn);
    });
  }, []);

  return null;
}
