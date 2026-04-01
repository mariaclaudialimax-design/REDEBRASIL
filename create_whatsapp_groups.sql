create table if not exists public.whatsapp_groups (
  group_jid text primary key,
  subject text not null,
  description text null,
  picture_url text null,
  invite_code text null,
  owner_jid text null,
  member_count integer not null default 0,
  is_active boolean not null default true,
  is_default boolean not null default false,
  send_offers boolean not null default true,
  send_coupons boolean not null default false,
  send_manual boolean not null default true,
  tags text[] not null default '{}',
  notes text null,
  metadata jsonb not null default '{}'::jsonb,
  last_sync_at timestamptz null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.whatsapp_group_participants (
  id uuid primary key default gen_random_uuid(),
  group_jid text not null references public.whatsapp_groups(group_jid) on delete cascade,
  participant_jid text not null,
  phone_number text null,
  display_name text null,
  role text null,
  status text not null default 'active',
  source text not null default 'sync',
  metadata jsonb not null default '{}'::jsonb,
  last_sync_at timestamptz null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint whatsapp_group_participants_status_check check (status in ('active', 'removed', 'failed'))
);

create table if not exists public.whatsapp_group_actions (
  id uuid primary key default gen_random_uuid(),
  group_jid text null references public.whatsapp_groups(group_jid) on delete set null,
  action_type text not null,
  initiated_by uuid null,
  status text not null default 'success',
  summary text null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists whatsapp_group_participants_group_jid_participant_jid_key
  on public.whatsapp_group_participants (group_jid, participant_jid);

create index if not exists whatsapp_groups_is_active_idx
  on public.whatsapp_groups (is_active);

create index if not exists whatsapp_groups_send_offers_idx
  on public.whatsapp_groups (send_offers);

create index if not exists whatsapp_group_participants_group_jid_idx
  on public.whatsapp_group_participants (group_jid);

create index if not exists whatsapp_group_participants_phone_number_idx
  on public.whatsapp_group_participants (phone_number);

create index if not exists whatsapp_group_actions_group_jid_idx
  on public.whatsapp_group_actions (group_jid, created_at desc);

alter table public.whatsapp_groups enable row level security;
alter table public.whatsapp_group_participants enable row level security;
alter table public.whatsapp_group_actions enable row level security;

create or replace function public.set_whatsapp_groups_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_whatsapp_groups_updated_at on public.whatsapp_groups;
create trigger trg_whatsapp_groups_updated_at
before update on public.whatsapp_groups
for each row
execute function public.set_whatsapp_groups_updated_at();

create or replace function public.set_whatsapp_group_participants_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_whatsapp_group_participants_updated_at on public.whatsapp_group_participants;
create trigger trg_whatsapp_group_participants_updated_at
before update on public.whatsapp_group_participants
for each row
execute function public.set_whatsapp_group_participants_updated_at();
