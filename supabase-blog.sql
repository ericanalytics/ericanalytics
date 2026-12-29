-- Blog Manager setup. Run this ONCE in Supabase -> SQL Editor.

-- 1) Posts table
create table if not exists blog_posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null,
  slug text not null unique,
  excerpt text not null default '',
  excerpt_auto boolean not null default true,  -- true = excerpt is generated from the post content
  content text not null default '',
  featured_image text not null default '',
  featured_image_alt text not null default '',
  category text not null default 'General',
  tags text[] not null default '{}',
  author_name text not null default 'Eric Case',
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,          -- future date + status 'published' = scheduled post
  meta_title text not null default '',
  meta_description text not null default '',
  og_image text not null default '',
  canonical_url text not null default '',
  noindex boolean not null default false,
  reading_minutes int not null default 1,
  deleted_at timestamptz             -- set = post is in Trash
);

create index if not exists blog_posts_public_idx on blog_posts (status, published_at desc);
create index if not exists blog_posts_category_idx on blog_posts (category);

-- Only the server (secret key) touches this table
alter table blog_posts enable row level security;

-- 2) Public image bucket for blog images (uploaded from the dashboard)
insert into storage.buckets (id, name, public)
values ('blog-images', 'blog-images', true)
on conflict (id) do nothing;
