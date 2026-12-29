-- Blog page settings (hero text, SEO, listing options, post-page CTA).
-- Run ONCE in Supabase -> SQL Editor. Safe to run again.

create table if not exists blog_settings (
  id int primary key default 1 check (id = 1),
  updated_at timestamptz not null default now(),

  -- page content
  hero_eyebrow text not null default 'The Eric Analytics Blog',
  hero_heading text not null default 'Tracking, analytics & ads insights',
  hero_subheading text not null default 'Practical guides on GA4, GTM, Google Ads and Meta tracking, so your numbers can be trusted.',
  empty_title text not null default 'No articles yet',
  empty_text text not null default 'New posts are on the way. Check back soon.',

  -- SEO for the /blog page
  meta_title text not null default '',
  meta_description text not null default '',
  og_image text not null default '',
  noindex boolean not null default false,

  -- listing options
  posts_per_page int not null default 9,
  default_layout text not null default 'grid' check (default_layout in ('grid', 'list')),
  default_sort text not null default 'newest' check (default_sort in ('newest', 'oldest', 'title')),
  show_featured boolean not null default true,
  show_search boolean not null default true,
  show_categories boolean not null default true,
  show_sort boolean not null default true,
  show_layout_switch boolean not null default true,

  -- call-to-action box at the end of every post
  cta_enabled boolean not null default true,
  cta_title text not null default 'Is your tracking telling you the truth?',
  cta_text text not null default 'Wrong conversion data means wasted ad spend. Let''s audit your GA4, GTM and ad-platform tracking and fix what is leaking.',
  cta_label text not null default 'Get a free consultation',
  cta_link text not null default '/#contact',

  -- default author for new posts
  default_author text not null default 'Eric Case'
);

insert into blog_settings (id) values (1) on conflict (id) do nothing;

alter table blog_settings enable row level security;
