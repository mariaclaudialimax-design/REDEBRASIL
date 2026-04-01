alter table public.whatsapp_groups
  add column if not exists slug text null,
  add column if not exists public_title text null,
  add column if not exists public_description text null,
  add column if not exists invite_link text null,
  add column if not exists logo_url text null,
  add column if not exists cover_url text null,
  add column if not exists category_slug text null,
  add column if not exists group_type text not null default 'general',
  add column if not exists display_order integer not null default 100,
  add column if not exists capacity_limit integer null,
  add column if not exists capacity_current integer null,
  add column if not exists is_public boolean not null default false,
  add column if not exists is_archived boolean not null default false,
  add column if not exists whatsapp_delay_minutes integer not null default 10,
  add column if not exists telegram_delay_minutes integer not null default 10,
  add column if not exists allow_auto_post boolean not null default true,
  add column if not exists allow_telegram_post boolean not null default false;

create index if not exists whatsapp_groups_slug_idx
  on public.whatsapp_groups (slug);

create index if not exists whatsapp_groups_category_slug_idx
  on public.whatsapp_groups (category_slug);

create index if not exists whatsapp_groups_is_public_idx
  on public.whatsapp_groups (is_public, is_archived, display_order);

create unique index if not exists whatsapp_groups_slug_key
  on public.whatsapp_groups (slug)
  where slug is not null;
