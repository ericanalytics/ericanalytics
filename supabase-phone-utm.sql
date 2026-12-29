-- Run this once in Supabase -> SQL Editor
alter table contact_submissions
  add column if not exists phone text,
  add column if not exists utm_id text;
