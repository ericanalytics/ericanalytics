import sanitizeHtml from 'sanitize-html';
import hljs from 'highlight.js/lib/common';

export const SITE_URL = 'https://ericanalytics.net';
export const BLOG_BUCKET = 'blog-images';
export const BLOG_TAG = 'blog';

// /blog/<slug> must never clash with a real route
export const RESERVED_SLUGS = ['category', 'tag', 'page', 'feed', 'preview', 'new', 'admin', 'search'];

export type PostStatus = 'draft' | 'published';

export type BlogPost = {
  id: string;
  created_at: string;
  updated_at: string;
  title: string;
  slug: string;
  excerpt: string;
  excerpt_auto: boolean;
  content: string;
  featured_image: string;
  featured_image_alt: string;
  category: string;
  tags: string[];
  author_name: string;
  status: PostStatus;
  published_at: string | null;
  meta_title: string;
  meta_description: string;
  og_image: string;
  canonical_url: string;
  noindex: boolean;
  reading_minutes: number;
  // end-of-article box, set separately for each post (empty title = no box)
  cta_title?: string;
  cta_text?: string;
  cta_label?: string;
  cta_link?: string;
  // FAQ repeater, shown as an accordion after the article
  faqs?: BlogFaq[];
  faq_heading?: string; // empty = no heading above the accordion
  deleted_at: string | null;
};

export type BlogFaq = { question: string; answer: string };

export type BlogListItem = Omit<BlogPost, 'content' | 'faqs'>;

export const LIST_COLUMNS =
  'id,created_at,updated_at,title,slug,excerpt,excerpt_auto,featured_image,featured_image_alt,category,tags,author_name,status,published_at,meta_title,meta_description,og_image,canonical_url,noindex,reading_minutes,deleted_at';

// ---------- text helpers ----------

export function slugify(input: string, max = 90) {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

function decodeEntities(s: string) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

export function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function textFromHtml(html: string) {
  // put a space between blocks so words from neighbouring paragraphs do not stick together
  const spaced = (html || '').replace(/<\/(p|h[1-6]|li|pre|tr|td|th|div|blockquote|figcaption)>|<br\s*\/?>/gi, ' ');
  const stripped = sanitizeHtml(spaced, { allowedTags: [], allowedAttributes: {} });
  return decodeEntities(stripped).replace(/\s+/g, ' ').trim();
}

export function readingMinutes(html: string) {
  const words = textFromHtml(html).split(' ').filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

export function makeExcerpt(content: string, max = 160) {
  const text = textFromHtml(content);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:-]+$/, '')}...`;
}

// ---------- sanitizing (runs on every save) ----------

const YT_HOSTS = ['www.youtube.com', 'www.youtube-nocookie.com'];

export function sanitizeContent(html: string) {
  return sanitizeHtml(html || '', {
    allowedTags: [
      'h2', 'h3', 'h4', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'sub', 'sup',
      'a', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr', 'img', 'figure', 'figcaption',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col', 'div', 'span', 'iframe',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel', 'title'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      th: ['colspan', 'rowspan', 'data-colwidth'],
      td: ['colspan', 'rowspan', 'data-colwidth'],
      col: ['span'],
      div: ['data-youtube-video'],
      iframe: ['src', 'width', 'height', 'allowfullscreen', 'frameborder', 'allow', 'title', 'loading', 'referrerpolicy'],
      ol: ['start'],
    },
    allowedClasses: {
      code: [/^language-[\w+-]+$/],
      pre: [/^language-[\w+-]+$/],
    },
    allowedStyles: {
      '*': { 'text-align': [/^(left|right|center|justify)$/] },
      table: { 'min-width': [/^\d+(\.\d+)?px$/], width: [/^\d+(\.\d+)?(px|%)$/] },
      col: { 'min-width': [/^\d+(\.\d+)?px$/], width: [/^\d+(\.\d+)?(px|%)$/] },
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https'], iframe: ['https'] },
    allowedIframeHostnames: YT_HOSTS,
    allowProtocolRelative: false,
    // drop iframes whose address was rejected (anything that is not YouTube)
    exclusiveFilter: (frame) => frame.tag === 'iframe' && !frame.attribs.src,
    transformTags: {
      a: (tagName, attribs) => {
        const out = { ...attribs };
        if (out.target === '_blank') out.rel = 'noopener noreferrer';
        else delete out.target;
        return { tagName, attribs: out };
      },
    },
  });
}

// ---------- rendering for the public site ----------

export type TocItem = { id: string; text: string; level: 2 | 3 };

export function renderPostContent(html: string): { html: string; toc: TocItem[] } {
  let out = html || '';

  // 1) syntax highlighting for code blocks
  out = out.replace(
    /<pre(?:\s[^>]*)?>\s*<code(?:\s+class="language-([\w+-]+)")?[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/g,
    (_m, lang: string | undefined, body: string) => {
      const code = decodeEntities(body);
      const known = lang && hljs.getLanguage(lang) ? lang : '';
      const inner = known
        ? hljs.highlight(code, { language: known, ignoreIllegals: true }).value
        : escapeHtml(code);
      const label = known || lang || 'text';
      return `<pre class="hljs" data-lang="${escapeHtml(label)}"><code class="hljs language-${escapeHtml(known || 'plaintext')}">${inner}</code></pre>`;
    }
  );

  // 2) heading ids + table of contents (h2 and h3)
  const toc: TocItem[] = [];
  const used = new Set<string>();
  out = out.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g, (_m, level: string, attrs: string, inner: string) => {
    const text = textFromHtml(inner);
    let id = slugify(text, 60) || 'section';
    let n = 2;
    while (used.has(id)) id = `${slugify(text, 54) || 'section'}-${n++}`;
    used.add(id);
    if (text) toc.push({ id, text, level: Number(level) as 2 | 3 });
    return `<h${level}${attrs} id="${id}">${inner}</h${level}>`;
  });

  // 3) lazy images, scrollable tables
  out = out.replace(/<img\s/g, '<img loading="lazy" decoding="async" ');
  out = out.replace(/<table([^>]*)>/g, '<div class="table-wrap"><table$1>').replace(/<\/table>/g, '</table></div>');

  return { html: out, toc };
}

// ---------- URLs ----------

export const postUrl = (slug: string) => `${SITE_URL}/blog/${slug}`;

export function isLive(p: Pick<BlogListItem, 'status' | 'published_at' | 'deleted_at'>) {
  return (
    p.status === 'published' &&
    !p.deleted_at &&
    !!p.published_at &&
    new Date(p.published_at).getTime() <= Date.now()
  );
}

export function formatPostDate(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}
