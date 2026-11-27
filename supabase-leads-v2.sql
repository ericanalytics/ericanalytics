-- Run this once in Supabase -> SQL Editor
-- (UTM/source capture, follow-up reminder, trash, reply history)

alter table contact_submissions
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_term text,
  add column if not exists utm_content text,
  add column if not exists gclid text,
  add column if not exists fbclid text,
  add column if not exists landing_page text,
  add column if not exists referrer text,
  add column if not exists follow_up_at date,
  add column if not exists deleted_at timestamptz;

create index if not exists contact_submissions_deleted_idx on contact_submissions (deleted_at);
create index if not exists contact_submissions_followup_idx on contact_submissions (follow_up_at);

-- Reply / activity history
create table if not exists lead_activity (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references contact_submissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null,   -- status | reply | template | followup | note | trash | restore | summary
  detail text not null default ''
);
create index if not exists lead_activity_lead_idx on lead_activity (lead_id, created_at desc);
alter table lead_activity enable row level security;
