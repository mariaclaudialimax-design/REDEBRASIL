create table if not exists public.whatsapp_dispatch_queue (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  target_ref text not null,
  group_jid text null references public.whatsapp_groups(group_jid) on delete set null,
  product_id text not null,
  product_slug text null,
  category_slug text null,
  product_signature text null,
  status text not null default 'pending',
  available_after timestamptz not null default timezone('utc', now()),
  last_attempt_at timestamptz null,
  sent_at timestamptz null,
  attempt_count integer not null default 0,
  error_message text null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint whatsapp_dispatch_queue_channel_check check (channel in ('whatsapp', 'telegram')),
  constraint whatsapp_dispatch_queue_status_check check (status in ('pending', 'processing', 'sent', 'failed', 'cancelled'))
);

create unique index if not exists whatsapp_dispatch_queue_target_product_key
  on public.whatsapp_dispatch_queue (channel, target_ref, product_id);

create unique index if not exists whatsapp_dispatch_queue_target_signature_key
  on public.whatsapp_dispatch_queue (channel, target_ref, product_signature)
  where product_signature is not null and product_signature <> '';

create index if not exists whatsapp_dispatch_queue_status_available_idx
  on public.whatsapp_dispatch_queue (status, available_after, created_at);

create index if not exists whatsapp_dispatch_queue_group_channel_idx
  on public.whatsapp_dispatch_queue (group_jid, channel, status, created_at);

alter table public.whatsapp_dispatch_queue enable row level security;

create or replace function public.set_whatsapp_dispatch_queue_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_whatsapp_dispatch_queue_updated_at on public.whatsapp_dispatch_queue;
create trigger trg_whatsapp_dispatch_queue_updated_at
before update on public.whatsapp_dispatch_queue
for each row
execute function public.set_whatsapp_dispatch_queue_updated_at();
