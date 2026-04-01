create table if not exists public.email_audience (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  user_id uuid null,
  full_name text null,
  source text not null default 'unknown',
  account_status text not null default 'lead',
  newsletter_status text not null default 'not_subscribed',
  marketing_consent boolean not null default false,
  confirmed_account_at timestamptz null,
  last_seen_at timestamptz not null default timezone('utc', now()),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint email_audience_account_status_check check (account_status in ('lead', 'registered')),
  constraint email_audience_newsletter_status_check check (newsletter_status in ('not_subscribed', 'pending', 'subscribed', 'unsubscribed'))
);

create unique index if not exists email_audience_email_key on public.email_audience (email);
create index if not exists email_audience_user_id_idx on public.email_audience (user_id);
create index if not exists email_audience_source_idx on public.email_audience (source);
create index if not exists email_audience_newsletter_status_idx on public.email_audience (newsletter_status);

alter table public.email_audience enable row level security;

create or replace function public.set_email_audience_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_email_audience_updated_at on public.email_audience;
create trigger trg_email_audience_updated_at
before update on public.email_audience
for each row
execute function public.set_email_audience_updated_at();
