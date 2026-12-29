-- Run once in Supabase -> SQL Editor BEFORE deploying. Safe to run again.
alter table blog_posts
  add column if not exists cta_title text not null default '',
  add column if not exists cta_text text not null default '',
  add column if not exists cta_label text not null default '',
  add column if not exists cta_link text not null default '';
