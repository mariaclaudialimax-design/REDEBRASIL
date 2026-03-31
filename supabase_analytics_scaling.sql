-- Analytics scaling baseline for admin monitoring
-- Run in Supabase SQL editor (safe to re-run).

create table if not exists public.analytics_daily (
  day date primary key,
  page_views integer not null default 0,
  view_content integer not null default 0,
  cta_clicks integer not null default 0,
  leads integer not null default 0,
  redirect_clicks integer not null default 0,
  purchases integer not null default 0,
  revenue numeric(12,2) not null default 0,
  commission numeric(12,2) not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists analytics_daily_day_idx on public.analytics_daily(day desc);

create table if not exists public.analytics_alerts (
  id uuid primary key default gen_random_uuid(),
  alert_day date not null,
  alert_key text not null,
  severity text not null default 'warning',
  title text not null,
  description text not null,
  status text not null default 'open',
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz null
);

create unique index if not exists analytics_alerts_unique_day_key
  on public.analytics_alerts(alert_day, alert_key);

create index if not exists analytics_alerts_status_idx
  on public.analytics_alerts(status, created_at desc);

-- Optional columns for operational health metadata in global settings
alter table public.settings add column if not exists analytics_rollup_last_run timestamptz null;
alter table public.settings add column if not exists analytics_alert_last_run timestamptz null;
