-- Run this once in Supabase -> SQL Editor

-- 1) Backups (JSON snapshots of contact_submissions)
create table if not exists lead_backups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null default 'auto',          -- 'auto' | 'manual'
  lead_count int not null default 0,
  data jsonb not null
);
create index if not exists lead_backups_created_idx on lead_backups (created_at desc);

-- 2) Backup settings (single row)
create table if not exists backup_config (
  id int primary key default 1,
  auto_enabled boolean not null default true,
  keep_count int not null default 30,
  updated_at timestamptz not null default now(),
  constraint backup_config_single check (id = 1)
);
insert into backup_config (id) values (1) on conflict (id) do nothing;

-- 3) Custom email templates
create table if not exists email_templates (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,
  subject text not null default '',
  body text not null default '',
  sort_order int not null default 0
);

-- Only the server (secret key) touches these tables
alter table lead_backups enable row level security;
alter table backup_config enable row level security;
alter table email_templates enable row level security;
