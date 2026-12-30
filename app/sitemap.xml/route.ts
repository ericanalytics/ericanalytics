import { SITE_URL, postUrl } from '../../lib/blog';
import { getSitemapEntries } from '../../lib/blogData';

export const revalidate = 600;

export async function GET() {
  const entries = await getSitemapEntries();

  const urls = [
    `  <url>\n    <loc>${SITE_URL}/</loc>\n    <priority>1.0</priority>\n  </url>`,
    `  <url>\n    <loc>${SITE_URL}/blog</loc>\n    <priority>0.8</priority>\n  </url>`,
    ...entries.map(
      (e) =>
        `  <url>\n    <loc>${postUrl(e.slug)}</loc>\n    <lastmod>${new Date(e.updated_at || e.published_at).toISOString()}</lastmod>\n    <priority>0.7</priority>\n  </url>`
    ),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}