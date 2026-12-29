# Blog Manager: setup

1. Supabase -> SQL Editor -> run these (each is safe to run again):
   - `supabase-blog.sql`           (posts table + image bucket)
   - `supabase-blog-settings.sql`  (blog page settings: heading, SEO title/description, listing options, CTA)
2. `npm install`
3. `npm run dev` -> /lead-dashboard -> **Blog** tab
   - **Posts**: write, schedule and manage articles
   - **Blog page settings**: everything on /blog (heading, SEO, search/filter/grid-list options, CTA box)

Public URLs: /blog, /blog/<slug>, /blog/feed.xml, /blog-sitemap.xml
