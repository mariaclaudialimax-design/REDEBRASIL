-- GO-LIVE OPERACIONAL (manual e seguro)
-- Este arquivo NAO roda automaticamente.
-- Execute passo a passo no SQL Editor do Supabase.

begin;

-- 1) Auditoria rapida: veja status atual
select
  group_jid,
  subject,
  category_slug,
  group_type,
  is_active,
  send_offers,
  allow_auto_post,
  whatsapp_delay_minutes
from public.whatsapp_groups
order by display_order asc, subject asc;

-- 2) Garantir slugs unicos por seguranca (somente diagnostico)
-- Se retornar linhas, corrigir slug antes de prosseguir.
select slug, count(*)
from public.whatsapp_groups
where slug is not null
group by slug
having count(*) > 1;

-- 3) Manter presets desligados (nao participam do roteamento real)
update public.whatsapp_groups
set
  is_active = false,
  send_offers = false,
  allow_auto_post = false,
  is_public = false
where group_jid ilike 'preset-%';

-- 4) Ativar grupos reais (nao preset) para publicacao automatica
-- Ajuste o filtro se quiser ativar apenas alguns.
update public.whatsapp_groups
set
  is_active = true,
  send_offers = true,
  allow_auto_post = true
where group_jid not ilike 'preset-%'
  and coalesce(is_archived, false) = false;

-- 5) Opcional: publicar no hub apenas os grupos reais ativos
update public.whatsapp_groups
set is_public = true
where group_jid not ilike 'preset-%'
  and coalesce(is_archived, false) = false;

-- 6) Checklist final
select
  group_jid,
  subject,
  category_slug,
  group_type,
  is_active,
  send_offers,
  allow_auto_post,
  is_public,
  whatsapp_delay_minutes,
  telegram_delay_minutes
from public.whatsapp_groups
order by display_order asc, subject asc;

commit;
