alter table public.whatsapp_groups
  add column if not exists telegram_chat_id text null;

create table if not exists public.whatsapp_dispatch_logs (
  id uuid primary key default gen_random_uuid(),
  group_jid text null references public.whatsapp_groups(group_jid) on delete set null,
  channel text not null,
  product_id text not null,
  product_slug text null,
  category_slug text null,
  product_signature text null,
  status text not null default 'sent',
  sent_at timestamptz not null default timezone('utc', now()),
  available_after timestamptz null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint whatsapp_dispatch_logs_channel_check check (channel in ('whatsapp', 'telegram')),
  constraint whatsapp_dispatch_logs_status_check check (status in ('sent', 'skipped', 'failed'))
);

create index if not exists whatsapp_dispatch_logs_group_channel_sent_idx
  on public.whatsapp_dispatch_logs (group_jid, channel, sent_at desc);

create index if not exists whatsapp_dispatch_logs_product_channel_idx
  on public.whatsapp_dispatch_logs (product_id, channel, created_at desc);

create index if not exists whatsapp_dispatch_logs_signature_group_idx
  on public.whatsapp_dispatch_logs (group_jid, channel, product_signature, sent_at desc);

create index if not exists whatsapp_groups_telegram_chat_id_idx
  on public.whatsapp_groups (telegram_chat_id);

alter table public.whatsapp_dispatch_logs enable row level security;
