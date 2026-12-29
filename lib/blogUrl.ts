// Builds /blog URLs. Values equal to the defaults are left out so URLs stay short and clean.
export type BlogQuery = { q?: string; category?: string; sort?: string; view?: string; page?: number };

export function blogHref(o: BlogQuery, defaults: { sort: string; view: string }) {
  const p = new URLSearchParams();
  if (o.q) p.set('q', o.q);
  if (o.category) p.set('category', o.category);
  if (o.sort && o.sort !== defaults.sort) p.set('sort', o.sort);
  if (o.view && o.view !== defaults.view) p.set('view', o.view);
  if (o.page && o.page > 1) p.set('page', String(o.page));
  const s = p.toString();
  return s ? `/blog?${s}` : '/blog';
}
